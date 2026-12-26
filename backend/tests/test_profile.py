import pytest

from conftest import PASSWORD, Account
from test_auth import login

NEW = "a-brand-new-one"


def details(account, kind="user", **changes):
    body = {"name": "asha r", "email": "new@example.com", "current_password": PASSWORD, **changes}
    return account.put(f"/api/{kind}/profile", json=body)


def new_password(account, kind="user", current=PASSWORD, password=NEW):
    return account.put(f"/api/{kind}/password", json={"current_password": current, "password": password})


@pytest.mark.parametrize("kind", ["user", "agency"])
def test_name_and_email_can_be_changed(request, client, kind):
    account = request.getfixturevalue(kind)
    assert account.get(f"/api/{kind}/profile").json == {"name": account.name, "email": account.email}
    assert details(account, kind).status_code == 200
    assert account.get(f"/api/{kind}/profile").json == {"name": "asha r", "email": "new@example.com"}
    assert account.get("/api/session").json[kind]["name"] == "asha r"
    assert login(client, kind, "new@example.com").status_code == 200


@pytest.mark.parametrize(
    "changes,status",
    [
        ({"current_password": "wrong"}, 403), ({"current_password": None}, 403), ({"name": ""}, 400),
        ({"name": "a@b.in"}, 400), ({"email": "nonsense"}, 400),
    ],
)
def test_bad_changes_are_refused(user, changes, status):
    assert details(user, **changes).status_code == status
    assert user.get("/api/user/profile").json["name"] == "asha"


def test_taken_names_and_emails_are_refused(app, user):
    other = Account(app, "user", "ravi")
    assert details(user, name="ravi").status_code == 409
    assert details(user, email=other.email).status_code == 409


def test_keeping_the_same_details_is_fine(user):
    assert details(user, name="asha", email=user.email).status_code == 200


@pytest.mark.parametrize("kind", ["user", "agency"])
def test_new_password_logs_out_other_devices(request, app, kind):
    account = request.getfixturevalue(kind)
    elsewhere = app.test_client()
    login(elsewhere, kind, account.email)
    assert new_password(account, kind).status_code == 200
    assert account.get(f"/api/{kind}/profile").status_code == 200
    assert elsewhere.get(f"/api/{kind}/profile").status_code == 401
    assert elsewhere.get("/api/session").json[kind] is None
    assert login(elsewhere, kind, account.email).status_code == 401
    assert login(elsewhere, kind, account.email, NEW).status_code == 200


def test_password_change_checks_its_input(user):
    assert new_password(user, current="wrong").status_code == 403
    assert new_password(user, password="short").status_code == 400


def test_profile_needs_a_login(client, user):
    assert client.get("/api/user/profile").status_code == 401
    assert user.get("/api/agency/profile").status_code == 401
    assert new_password(client).status_code == 401


def test_new_admin_password_logs_the_admin_out(app, admin):
    from create_admin import save

    with app.app_context():
        save("owner@example.com", NEW)
    assert admin.get("/api/admin/report").status_code == 401
