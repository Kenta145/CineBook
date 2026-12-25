import pytest

from conftest import Account, make_past
from test_bookings import book, booked


def hold(account, screening_id, *seats):
    return account.post("/api/holds", json={"screening_id": screening_id, "seats": list(seats)})


def seats(client, screening_id):
    status = client.get(f"/api/screenings/{screening_id}/seats").json
    return {name: status[name] for name in ("booked", "held", "yours")}


def seconds_left(client, screening_id):
    return client.get(f"/api/screenings/{screening_id}/seats").json["seconds_left"]


def expire(db):
    db.execute("UPDATE seat_holds SET expires_at = '2020-01-01'")


@pytest.fixture
def rival(app):
    return Account(app, "user", "rival")


def test_held_seats_are_kept_from_everyone_else(user, rival, client, screening_id):
    response = hold(user, screening_id, "A1", "A2")
    assert response.status_code == 201
    assert 290 <= response.json["seconds_left"] <= 300
    assert seats(user, screening_id) == {"booked": [], "held": [], "yours": ["A1", "A2"]}
    for other in (rival, client):
        assert seats(other, screening_id) == {"booked": [], "held": ["A1", "A2"], "yours": []}
    assert hold(rival, screening_id, "A2", "A3").status_code == 409
    assert book(rival, screening_id, "A1").status_code == 409


def test_hold_can_be_turned_into_a_booking(user, rival, screening_id):
    hold(user, screening_id, "A1")
    assert book(user, screening_id, "A1").status_code == 201
    assert seats(rival, screening_id) == {"booked": ["A1"], "held": [], "yours": []}


def test_expired_hold_frees_the_seats(user, rival, screening_id, db):
    hold(user, screening_id, "A1", "A2")
    expire(db)
    assert seats(rival, screening_id)["held"] == []
    assert hold(rival, screening_id, "A1").status_code == 201
    assert book(rival, screening_id, "A2").status_code == 201


def test_expired_hold_can_still_be_booked_if_nobody_took_the_seat(user, screening_id, db):
    hold(user, screening_id, "A1")
    expire(db)
    assert book(user, screening_id, "A1").status_code == 201


def test_new_hold_replaces_the_old_one(user, rival, screening_id):
    hold(user, screening_id, "A1")
    hold(user, screening_id, "A2")
    assert seats(rival, screening_id)["held"] == ["A2"]


def test_hold_can_be_released(user, rival, screening_id):
    hold(user, screening_id, "A1")
    hold(rival, screening_id, "A5")
    assert user.delete(f"/api/holds/{screening_id}").status_code == 200
    assert seats(user, screening_id) == {"booked": [], "held": ["A5"], "yours": []}


def test_holds_follow_the_booking_rules(user, client, screening_id, db):
    assert hold(client, screening_id, "A1").status_code == 401
    assert hold(user, screening_id, "ZZ999").status_code == 400
    assert hold(user, 999999, "A1").status_code == 404
    book(user, screening_id, "A1")
    assert hold(user, screening_id, "A1").status_code == 409
    make_past(db, screening_id)
    assert hold(user, screening_id, "A2").status_code == 409


def test_show_with_holds_and_bookings_can_be_deleted(user, agency, screening_id, db):
    book(user, screening_id, "A1")
    hold(user, screening_id, "A2")
    assert agency.delete(f"/api/agency/screenings/{screening_id}").status_code == 200
    for table in ("orders", "bookings", "seat_holds"):
        db.execute(f"SELECT COUNT(*) AS n FROM {table}")
        assert db.fetchone()["n"] == 0, table


def test_seats_of_an_unknown_show_are_not_found(client):
    assert client.get("/api/screenings/999999/seats").status_code == 404


def test_time_left_survives_a_page_refresh(user, rival, screening_id, db):
    assert seconds_left(user, screening_id) == 0
    hold(user, screening_id, "A1")
    assert 290 <= seconds_left(user, screening_id) <= 300
    assert seconds_left(rival, screening_id) == 0
    expire(db)
    assert seconds_left(user, screening_id) == 0
