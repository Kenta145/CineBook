import re
from collections import Counter
from concurrent.futures import ThreadPoolExecutor

import pytest

from conftest import Account, make_past


def hold(account, screening_id, *seats):
    return account.post("/api/holds", json={"screening_id": screening_id, "seats": list(seats)})


def start_payment(account, screening_id):
    return account.post("/api/payments", json={"screening_id": screening_id})


def answer(account, payment, outcome="approve"):
    return account.post(f"/api/payments/{payment}/simulate", json={"outcome": outcome})


def book(account, screening_id, *seats):
    """The whole path to a ticket: hold, pay, booked. Returns the first refusal, if any."""
    held = hold(account, screening_id, *seats)
    if held.status_code != 201:
        return held
    payment = start_payment(account, screening_id)
    if payment.status_code != 201:
        return payment
    return answer(account, payment.json["reference"])


def booked(client, screening_id):
    return client.get(f"/api/screenings/{screening_id}/seats").json["booked"]


def test_one_booking_covers_all_its_seats(user, screening_id):
    response = book(user, screening_id, "A10", "A2")
    assert response.status_code == 201
    assert re.fullmatch(r"CB-[2-9A-HJKMNP-Z]{10}", response.json["reference"])
    assert booked(user, screening_id) == ["A2", "A10"]

    [booking] = user.get("/api/user/bookings").json
    assert booking == response.json
    assert booking["seats"] == ["A2", "A10"]
    assert (booking["total"], booking["movie_title"]) == ("500.00", "Monsoon")
    assert (booking["theater_name"], booking["screen_number"]) == ("Galaxy Bandra", 1)


def test_a_later_price_change_does_not_alter_a_booking(user, screening_id, db):
    book(user, screening_id, "A1")
    db.execute("UPDATE screenings SET price = 999")
    assert user.get("/api/user/bookings").json[0]["total"] == "250.00"


def test_seat_labels_continue_past_row_z():
    from cinebook.seats import labels

    everything = labels(270)
    assert (everything[0], everything[10], everything[259], everything[269]) == ("A1", "B1", "Z10", "AA10")


def test_booking_needs_a_login(client, screening_id):
    assert book(client, screening_id, "A1").status_code == 401


def test_seats_up_to_the_screen_capacity_can_be_booked(user, screening_id):
    assert book(user, screening_id, "B10").status_code == 201


@pytest.mark.parametrize("seat", ["C1", "H10", "ZZ999", "A0", "A11", "a1", "", None, 5, ["A1"]])
def test_seat_that_does_not_exist_is_rejected(user, screening_id, seat):
    assert book(user, screening_id, seat).status_code == 400
    assert booked(user, screening_id) == []


@pytest.mark.parametrize("seats", [[], "A1", None, ["A1", "A1"], [f"A{n}" for n in range(1, 11)] + ["B1"]])
def test_bad_seat_list_is_rejected(user, screening_id, seats):
    response = user.post("/api/holds", json={"screening_id": screening_id, "seats": seats})
    assert response.status_code == 400


def test_show_that_has_started_cannot_be_booked(user, screening_id, db):
    make_past(db, screening_id)
    response = book(user, screening_id, "A1")
    assert response.status_code == 409
    assert "started" in response.json["error"]


def test_unknown_show_is_not_found(user):
    assert book(user, 999999, "A1").status_code == 404


def test_taken_seat_blocks_the_whole_booking(user, screening_id):
    book(user, screening_id, "A2")
    response = book(user, screening_id, "A1", "A2")
    assert response.status_code == 409
    assert "A2" in response.json["error"]
    assert booked(user, screening_id) == ["A2"]


def test_many_people_racing_for_overlapping_seats(app, screening_id):
    people = [Account(app, "user", f"racer{n}") for n in range(20)]
    orders = [("A1", "A2") if n % 2 else ("A2", "A1") for n in range(20)]
    with ThreadPoolExecutor(20) as pool:
        codes = Counter(pool.map(lambda p, s: book(p, screening_id, *s).status_code, people, orders))
    assert codes == {201: 1, 409: 19}


def test_booking_list_shows_times_without_shifting_them(user, venue):
    screening_id = venue.schedule("2030-01-10T10:00").json["screening_id"]
    book(user, screening_id, "A1")
    assert user.get("/api/user/bookings").json[0]["start_time"] == "2030-01-10T10:00:00"


def test_only_the_owner_can_see_or_cancel_a_booking(app, user, client, screening_id):
    reference = book(user, screening_id, "A1", "A2").json["reference"]
    stranger = Account(app, "user", "stranger")
    for url in (f"/api/bookings/{reference}", f"/api/bookings/{reference}/qr.svg"):
        assert stranger.get(url).status_code == 404
        assert client.get(url).status_code == 401
    assert stranger.delete(f"/api/bookings/{reference}").status_code == 404
    assert user.delete(f"/api/bookings/{reference}").status_code == 200
    assert booked(user, screening_id) == []
    assert user.get("/api/user/bookings").json == []


def test_booking_cannot_be_cancelled_once_the_show_starts(user, screening_id, db):
    reference = book(user, screening_id, "A1").json["reference"]
    make_past(db, screening_id)
    assert user.delete(f"/api/bookings/{reference}").status_code == 409


def test_ticket_has_a_qr_code_of_its_own(user, screening_id):
    first, second = (book(user, screening_id, seat).json["reference"] for seat in ("A1", "A2"))
    image = user.get(f"/api/bookings/{first}/qr.svg")
    assert image.status_code == 200
    assert image.mimetype == "image/svg+xml"
    assert image.data != user.get(f"/api/bookings/{second}/qr.svg").data


def test_showtimes_tell_how_many_seats_are_left(user, venue, screening_id, db):
    def left():
        return user.get(f"/api/movies/{venue.movie_id}").json["screenings"][0]["seats_left"]

    assert left() == 20
    book(user, screening_id, "A1", "A2")
    hold(user, screening_id, "A3")
    assert left() == 17
    db.execute("UPDATE seat_holds SET expires_at = '2020-01-01'")
    assert left() == 18
