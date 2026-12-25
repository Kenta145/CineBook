import pytest
from flask import Flask
from flask.sessions import SecureCookieSessionInterface

from conftest import PASSWORD


def login(client, kind, who, password=PASSWORD, **options):
    return client.post(f"/api/{kind}/login", json={"email_or_username": who, "password": password}, **options)


def test_session_signed_with_the_old_public_key_is_rejected(client, agency, db):
    db.execute("SELECT agency_id FROM agencies")
    forger = Flask("forger")
    forger.secret_key = "your_secret_key"
    cookie = SecureCookieSessionInterface().get_signing_serializer(forger).dumps(
        {"agency_id": db.fetchone()["agency_id"]}
    )
    client.set_cookie("session", cookie)
    assert client.get("/api/agency/theaters").status_code == 401


@pytest.mark.parametrize("missing", ["SECRET_KEY", "MYSQL_PASSWORD", "PAYMENTS"])
def test_production_refuses_to_start_without_secrets(monkeypatch, missing):
    from cinebook import create_app

    monkeypatch.setenv("CINEBOOK_ENV", "production")
    monkeypatch.setenv("PAYMENTS", "simulated")
    monkeypatch.setenv("SECRET_KEY", "a-real-secret")
    monkeypatch.setenv("MYSQL_PASSWORD", "a-real-password")
    create_app()
    monkeypatch.delenv(missing)
    with pytest.raises(RuntimeError, match=missing):
        create_app()


def test_production_refuses_the_old_public_key(monkeypatch):
    from cinebook import create_app

    monkeypatch.setenv("CINEBOOK_ENV", "production")
    monkeypatch.setenv("PAYMENTS", "simulated")
    monkeypatch.setenv("MYSQL_PASSWORD", "a-real-password")
    monkeypatch.setenv("SECRET_KEY", "your_secret_key")
    with pytest.raises(RuntimeError, match="SECRET_KEY"):
        create_app()


def test_logout_ends_the_session(user):
    assert user.get("/api/user/bookings").status_code == 200
    assert user.post("/api/logout").status_code == 200
    assert user.get("/api/user/bookings").status_code == 401


def test_session_reports_who_is_logged_in(client, user, agency):
    assert client.get("/api/session").json == {"user": None, "agency": None, "admin": None}
    assert user.get("/api/session").json["user"]["name"] == "asha"
    assert agency.get("/api/session").json["agency"]["name"] == "Galaxy Cinemas"


def test_session_for_a_deleted_account_is_cleared(user, db):
    db.execute("DELETE FROM users")
    assert user.get("/api/session").json["user"] is None


def test_logging_in_as_an_agency_drops_the_user_login(user, agency):
    assert login(user, "agency", agency.email).status_code == 200
    assert user.get("/api/user/bookings").status_code == 401


@pytest.mark.parametrize("kind,field", [("user", "username"), ("agency", "name")])
def test_short_password_is_rejected(client, kind, field):
    body = {field: "ravi", "email": "ravi@example.com", "password": "short"}
    response = client.post(f"/api/{kind}/register", json=body)
    assert response.status_code == 400
    assert "8 characters" in response.json["error"]


def test_username_cannot_look_like_an_email(client):
    body = {"username": "asha@example.com", "email": "x@example.com", "password": PASSWORD}
    assert client.post("/api/user/register", json=body).status_code == 400


def test_duplicate_email_is_a_conflict(client, user):
    body = {"username": "other", "email": user.email, "password": PASSWORD}
    assert client.post("/api/user/register", json=body).status_code == 409


def test_two_agencies_with_one_name_can_both_log_in_by_name(client, agency, db):
    second = {"name": agency.name, "email": "second@example.com", "password": "another-password"}
    second_id = client.post("/api/agency/register", json=second).json["agency_id"]
    assert login(client, "agency", agency.name).json["agency_id"] != second_id
    assert login(client, "agency", agency.name, "another-password").json["agency_id"] == second_id


def test_wrong_password_is_rejected(client, user):
    assert login(client, "user", user.email, "wrong-password").status_code == 401


def test_repeated_login_attempts_are_slowed_down(client, app):
    app.config["LOGIN_ATTEMPTS_PER_MINUTE"] = 3

    def attempt(address):
        source = {"REMOTE_ADDR": address}
        return login(client, "user", "someone", "wrong-password", environ_base=source).status_code

    assert [attempt("203.0.113.7") for _ in range(4)] == [401, 401, 401, 429]
    assert attempt("203.0.113.8") == 401


def test_other_websites_cannot_read_the_api(client):
    headers = client.get("/api/cities", headers={"Origin": "https://evil.example"}).headers
    assert "Access-Control-Allow-Origin" not in headers


def test_session_cookie_is_protected(client, user):
    cookie = login(client, "user", user.email).headers["Set-Cookie"]
    assert "HttpOnly" in cookie
    assert "SameSite=Lax" in cookie


def test_login_limit_sees_real_visitors_behind_a_proxy(monkeypatch):
    from cinebook import create_app

    monkeypatch.setenv("TRUSTED_PROXIES", "1")
    app = create_app()
    app.config["LOGIN_ATTEMPTS_PER_MINUTE"] = 1

    def attempt(visitor):
        headers = {"X-Forwarded-For": f"6.6.6.6, {visitor}"}  # the first part can be made up by the visitor
        return login(app.test_client(), "user", "someone", "wrong-password", headers=headers).status_code

    assert [attempt("203.0.113.1"), attempt("203.0.113.2"), attempt("203.0.113.1")] == [401, 401, 429]
