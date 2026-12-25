from concurrent.futures import ThreadPoolExecutor

import pytest

from conftest import Account
from test_bookings import answer, book, booked, hold, start_payment


@pytest.fixture
def payment(user, screening_id):
    hold(user, screening_id, "A1", "A2")
    return start_payment(user, screening_id).json["reference"]


def test_payment_is_for_the_held_seats_at_the_server_price(user, screening_id, payment):
    details = user.get(f"/api/payments/{payment}").json
    assert (details["status"], details["amount"], details["seats"]) == ("pending", "500.00", ["A1", "A2"])
    assert details["screening_id"] == screening_id


def test_nothing_is_booked_until_the_payment_succeeds(user, screening_id, payment):
    assert booked(user, screening_id) == []
    assert user.get("/api/user/bookings").json == []
    assert user.post("/api/bookings", json={"screening_id": screening_id, "seats": ["A1"]}).status_code == 405
    assert answer(user, payment).json["seats"] == ["A1", "A2"]
    assert booked(user, screening_id) == ["A1", "A2"]


def test_payment_needs_held_seats(user, client, screening_id):
    assert start_payment(user, screening_id).status_code == 409
    assert start_payment(client, screening_id).status_code == 401


def test_declined_payment_books_nothing_and_can_be_tried_again(user, screening_id, payment):
    declined = answer(user, payment, "decline")
    assert declined.status_code == 402
    assert booked(user, screening_id) == []
    assert answer(user, payment).status_code == 409
    again = start_payment(user, screening_id).json["reference"]
    assert answer(user, again).status_code == 201


def test_answering_twice_gives_one_booking(user, app, payment):
    cookie = user.get_cookie("session").value

    def approve(_):
        client = app.test_client()
        client.set_cookie("session", cookie)
        return answer(client, payment)

    with ThreadPoolExecutor(5) as pool:
        responses = list(pool.map(approve, range(5)))
    assert {r.status_code for r in responses} == {201}
    assert len({r.json["reference"] for r in responses}) == 1
    assert len(user.get("/api/user/bookings").json) == 1


def test_money_goes_back_if_someone_else_got_the_seats(app, user, screening_id, payment, db):
    db.execute("UPDATE seat_holds SET expires_at = '2020-01-01'")
    book(Account(app, "user", "rival"), screening_id, "A2")
    response = answer(user, payment)
    assert response.status_code == 409
    assert "refunded" in response.json["error"]
    assert user.get(f"/api/payments/{payment}").json["status"] == "refunded"
    assert booked(user, screening_id) == ["A2"]
    assert answer(user, payment).status_code == 409


def test_other_people_cannot_see_or_answer_a_payment(app, payment):
    stranger = Account(app, "user", "stranger")
    assert stranger.get(f"/api/payments/{payment}").status_code == 404
    assert answer(stranger, payment).status_code == 404


def test_unknown_outcome_is_rejected(user, payment):
    assert answer(user, payment, "maybe").status_code == 400


def test_cancelling_refunds_the_payment(user, screening_id):
    reference = book(user, screening_id, "A1").json["reference"]
    assert user.get("/api/user/refunds").json == []
    user.delete(f"/api/bookings/{reference}")
    [refund] = user.get("/api/user/refunds").json
    assert (refund["amount"], refund["reason"]) == ("250.00", "customer")
    assert (refund["movie_title"], refund["theater_name"], refund["seats"]) == ("Monsoon", "Galaxy Bandra", ["A1"])


@pytest.mark.parametrize("what", ["screening", "screen", "theater"])
def test_customers_can_see_that_the_theater_cancelled(user, agency, venue, screening_id, what):
    book(user, screening_id, "A1")
    theater = f"/api/agency/theaters/{venue.theater_id}"
    url = {
        "screening": f"/api/agency/screenings/{screening_id}",
        "screen": f"{theater}/screens/{venue.screen_id}",
        "theater": theater,
    }[what]
    assert agency.delete(url).status_code == 200
    [refund] = user.get("/api/user/refunds").json
    assert (refund["reason"], refund["movie_title"], refund["seats"]) == ("theater", "Monsoon", ["A1"])


def test_refunds_are_private(app, user, screening_id):
    user.delete(f"/api/bookings/{book(user, screening_id, 'A1').json['reference']}")
    assert Account(app, "user", "stranger").get("/api/user/refunds").json == []
