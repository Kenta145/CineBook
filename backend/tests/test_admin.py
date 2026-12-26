import pytest

from conftest import PASSWORD, Account
from test_bookings import book, hold


def block(admin, kind, account_id, blocked=True):
    return admin.put(f"/api/admin/{kind}/{account_id}", json={"blocked": blocked})


def find(admin, kind, search=""):
    return admin.get(f"/api/admin/{kind}", query_string={"q": search}).json["found"]


# --- Who is an admin ---


def test_admin_can_log_in(admin):
    session = admin.get("/api/session").json
    assert session["admin"]["name"] == "owner@example.com"
    assert (session["user"], session["agency"]) == (None, None)


def test_nobody_can_sign_up_as_an_admin(client):
    body = {"name": "x", "username": "x", "email": "x@example.com", "password": PASSWORD}
    assert client.post("/api/admin/register", json=body).status_code in (404, 405)


@pytest.mark.parametrize(
    "method,path",
    [
        ("get", "report"), ("get", "users"), ("get", "agencies"), ("get", "discounts"), ("get", "reviews"),
        ("post", "discounts"), ("put", "users/1"), ("put", "agencies/1"), ("put", "discounts/1"),
    ],
)
def test_only_admins_get_in(client, user, agency, method, path):
    for visitor in (client, user, agency):
        assert getattr(visitor, method)(f"/api/admin/{path}", json={} if method != "get" else None).status_code == 401


def test_admin_command_creates_and_then_changes_the_password(app, client, db):
    from create_admin import save

    def login(password):
        body = {"email_or_username": "boss@example.com", "password": password}
        return client.post("/api/admin/login", json=body).status_code

    with app.app_context():
        save("boss@example.com", "first-password")
        assert login("first-password") == 200
        save("boss@example.com", "second-password")
    assert (login("first-password"), login("second-password")) == (401, 200)


@pytest.mark.parametrize("email,password", [("nonsense", PASSWORD), ("a@example.com", "short")])
def test_admin_command_checks_its_input(app, db, email, password):
    from cinebook.errors import ApiError
    from create_admin import save

    with app.app_context(), pytest.raises(ApiError):
        save(email, password)


# --- Users and agencies ---


def test_users_are_listed_with_what_they_booked(admin, user, screening_id):
    book(user, screening_id, "A1", "A2")
    [found] = find(admin, "users")
    assert (found["name"], found["email"], found["bookings"], found["spent"]) == ("asha", user.email, 1, "500.00")
    assert found["blocked_at"] is None
    assert "password" not in found


def test_agencies_are_listed_with_their_sales(admin, user, agency, screening_id):
    book(user, screening_id, "A1")
    [found] = find(admin, "agencies")
    assert (found["name"], found["theaters"], found["bookings"], found["revenue"]) == ("Galaxy Cinemas", 1, 1, "250.00")
    assert "password" not in found


def test_search_by_name_or_email(app, admin, user):
    Account(app, "user", "ravi_k")
    assert [u["name"] for u in find(admin, "users", "RAVI")] == ["ravi_k"]
    assert [u["name"] for u in find(admin, "users", "asha@")] == ["asha"]
    assert [u["name"] for u in find(admin, "users", "_")] == ["ravi_k"]  # not a wildcard
    assert find(admin, "users", "%") == []


def test_long_lists_come_in_pages(admin, db):
    for number in range(30):
        db.execute("INSERT INTO users (username, email, password) VALUES (%s, %s, '')", (f"u{number:02}", f"{number}@x.in"))
    first = admin.get("/api/admin/users").json
    second = admin.get("/api/admin/users?page=2").json
    assert (first["total"], len(first["found"]), len(second["found"])) == (30, 25, 5)
    assert first["found"][0]["name"] == "u00"
    assert admin.get("/api/admin/users?page=0").status_code == 400


def test_blocked_user_is_out_at_once_and_can_return(admin, user, screening_id):
    book(user, screening_id, "A1")
    user_id = find(admin, "users")[0]["id"]
    assert block(admin, "users", user_id).status_code == 200
    assert user.get("/api/user/bookings").status_code == 401
    assert user.get("/api/session").json["user"] is None
    body = {"email_or_username": user.email, "password": PASSWORD}
    refused = user.post("/api/user/login", json=body)
    assert (refused.status_code, "blocked" in refused.json["error"]) == (403, True)
    assert user.post("/api/user/login", json={**body, "password": "wrong"}).status_code == 401
    block(admin, "users", user_id, False)
    assert user.post("/api/user/login", json=body).status_code == 200
    assert len(user.get("/api/user/bookings").json) == 1


def test_blocked_agency_is_out_and_off_sale(admin, agency, user, client, venue, screening_id):
    ticket = book(user, screening_id, "A1").json["reference"]
    hold(user, screening_id, "A2")
    venue.add_movie("Later", release_date="2090-01-01")
    block(admin, "agencies", find(admin, "agencies")[0]["id"])
    assert agency.get("/api/agency/theaters").status_code == 401
    assert client.get("/api/movies").json == []
    assert client.get("/api/movies/coming-soon").json == []
    assert client.get("/api/theaters").json == []
    assert client.get(f"/api/movies/{venue.movie_id}").json["screenings"] == []
    assert hold(user, screening_id, "A3").status_code == 409
    assert user.post("/api/payments", json={"screening_id": screening_id}).status_code == 409
    # Tickets that were already sold can still be shown, or cancelled for a refund.
    assert user.get(f"/api/bookings/{ticket}").status_code == 200
    assert user.delete(f"/api/bookings/{ticket}").status_code == 200


def test_unblocked_agency_sells_again(admin, client, screening_id):
    agency_id = find(admin, "agencies")[0]["id"]
    block(admin, "agencies", agency_id)
    block(admin, "agencies", agency_id, False)
    assert len(client.get("/api/movies").json) == 1


@pytest.mark.parametrize("kind", ["users", "agencies"])
def test_bad_block_requests(admin, kind):
    assert block(admin, kind, 999999).status_code == 404
    assert block(admin, kind, 1, "yes").status_code == 400


# --- Report ---


def test_report_covers_every_agency(app, admin, user, screening_id):
    from conftest import Venue

    rival = Venue(Account(app, "agency", "Rival Screens"))
    book(user, screening_id, "A1", "A2")
    book(user, rival.schedule(price="100").json["screening_id"], "A1")
    report = admin.get("/api/admin/report?days=7").json
    assert (report["revenue"], report["tickets"], report["bookings"]) == ("600.00", 3, 2)
    assert report["agencies"] == [
        {"name": "Galaxy Cinemas", "tickets": 2, "revenue": "500.00"},
        {"name": "Rival Screens", "tickets": 1, "revenue": "100.00"},
    ]
    assert (report["user_count"], report["agency_count"], report["upcoming_count"]) == (1, 2, 2)


def test_empty_report(admin):
    report = admin.get("/api/admin/report").json
    assert (report["revenue"], report["agencies"], report["discounts"]) == ("0.00", [], "0.00")
