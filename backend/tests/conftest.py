"""Tests run against a real MySQL/MariaDB server, in a database of their own.

The database name is fixed here, so running the tests can never touch the
data the app uses.
"""
import os
import sys
from datetime import datetime, timedelta
from pathlib import Path

import mysql.connector
import pytest

# Parallel test workers each get their own database.
TEST_DB = "cinebook_test_" + os.environ.get("PYTEST_XDIST_WORKER", "main")
BACKEND = Path(__file__).resolve().parents[1]

os.environ["MYSQL_DB"] = TEST_DB
os.environ.setdefault("MYSQL_HOST", "127.0.0.1")
os.environ["SECRET_KEY"] = "test-secret"
sys.path.insert(0, str(BACKEND))

from app import app as flask_app  # noqa: E402

TABLES = ["reviews", "payments", "discounts", "admins", "seat_holds", "bookings", "orders", "screenings", "agency_movies", "screens", "movies", "theaters", "agencies", "users"]
PASSWORD = "correct-horse"


def connect(**extra):
    return mysql.connector.connect(
        host=os.environ["MYSQL_HOST"],
        port=int(os.environ.get("MYSQL_PORT", 3306)),
        user=os.environ.get("MYSQL_USER", "root"),
        password=os.environ.get("MYSQL_PASSWORD", "root"),
        autocommit=True,
        **extra,
    )


def load_schema(path=BACKEND / "init_db.sql", database=TEST_DB):
    sql = path.read_text().replace("cinema1", database)
    lines = [line.split("--")[0] for line in sql.splitlines()]
    connection = connect()
    cursor = connection.cursor()
    for statement in "\n".join(lines).split(";"):
        if statement.strip():
            cursor.execute(statement)
    connection.close()


@pytest.fixture(scope="session")
def schema():
    connection = connect()
    connection.cursor().execute(f"DROP DATABASE IF EXISTS {TEST_DB}")
    connection.close()
    load_schema()


@pytest.fixture
def db(schema):
    connection = connect(database=TEST_DB)
    cursor = connection.cursor(dictionary=True, buffered=True)
    for table in TABLES:
        cursor.execute(f"DELETE FROM {table}")
    yield cursor
    connection.close()


@pytest.fixture
def app(db):
    flask_app.config.update(TESTING=False, LOGIN_ATTEMPTS_PER_MINUTE=1000)
    return flask_app


@pytest.fixture
def client(app):
    return app.test_client()


class Account:
    """A logged-in browser."""

    def __init__(self, app, kind, name):
        self.http = app.test_client()
        self.name = name
        self.email = f"{name.lower().replace(' ', '')}@example.com"
        name_field = "username" if kind == "user" else "name"
        created = self.http.post(
            f"/api/{kind}/register",
            json={name_field: name, "email": self.email, "password": PASSWORD},
        )
        assert created.status_code == 201, created.text
        logged_in = self.http.post(
            f"/api/{kind}/login", json={"email_or_username": self.email, "password": PASSWORD}
        )
        assert logged_in.status_code == 200, logged_in.text

    def __getattr__(self, method):
        return getattr(self.http, method)


@pytest.fixture
def user(app):
    return Account(app, "user", "asha")


@pytest.fixture
def agency(app):
    return Account(app, "agency", "Galaxy Cinemas")


@pytest.fixture
def admin(app):
    from create_admin import save

    with app.app_context():
        save("owner@example.com", PASSWORD)
    http = app.test_client()
    body = {"email_or_username": "owner@example.com", "password": PASSWORD}
    assert http.post("/api/admin/login", json=body).status_code == 200
    return http


def at(days=1, hour=18):
    """A theater-local time, written the way the browser's date picker sends it."""
    day = datetime.now() + timedelta(days=days)
    return day.replace(hour=hour, minute=0, second=0, microsecond=0).strftime("%Y-%m-%dT%H:%M")


class Venue:
    def __init__(self, agency, capacity=20):
        self.agency = agency
        self.movie_id = self.add_movie("Monsoon", duration_minutes=130)
        self.theater_id = agency.post(
            "/api/agency/theaters", json={"name": "Galaxy Bandra", "address": "Hill Road", "city_id": 1}
        ).json["theater_id"]
        self.screen_id = agency.post(
            f"/api/agency/theaters/{self.theater_id}/screens", json={"screen_number": 1, "capacity": capacity}
        ).json["screen_id"]

    def add_movie(self, title, **fields):
        return self.agency.post("/api/agency/movies", json={"title": title, **fields}).json["movie_id"]

    def schedule(self, start=None, **fields):
        body = {
            "movie_id": self.movie_id,
            "screen_id": self.screen_id,
            "start_time": start or at(),
            # The browser used to send this; the server must not depend on it.
            "end_time": "2099-01-01 00:00:00",
            "price": "250.00",
            **fields,
        }
        return self.agency.post("/api/agency/screenings", json=body)


@pytest.fixture
def venue(agency):
    return Venue(agency)


@pytest.fixture
def screening_id(venue):
    return venue.schedule().json["screening_id"]


def make_past(db, screening_id):
    db.execute(
        "UPDATE screenings SET start_time='2020-01-01 10:00', end_time='2020-01-01 12:00' WHERE screening_id=%s",
        (screening_id,),
    )
