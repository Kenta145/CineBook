import pytest

from cinebook import clock
from conftest import Account
from test_bookings import book


def check_in(account, reference):
    return account.post("/api/agency/check-in", json={"reference": reference})


def move_show(db, screening_id, minutes):
    db.execute(
        """UPDATE screenings SET start_time = %s + INTERVAL %s MINUTE, end_time = %s + INTERVAL %s MINUTE
           WHERE screening_id = %s""",
        (clock.now(), minutes, clock.now(), minutes + 120, screening_id),
    )


@pytest.fixture
def ticket(user, screening_id, db):
    reference = book(user, screening_id, "A1", "A2").json["reference"]
    move_show(db, screening_id, 30)
    return reference


def test_ticket_is_accepted_once(agency, ticket):
    first = check_in(agency, ticket)
    assert first.status_code == 200
    assert (first.json["movie_title"], first.json["seats"]) == ("Monsoon", ["A1", "A2"])
    second = check_in(agency, ticket)
    assert second.status_code == 409
    assert "already used" in second.json["error"]


def test_typed_reference_can_be_untidy(agency, ticket):
    assert check_in(agency, f" {ticket.lower()} ").status_code == 200


def test_ticket_for_another_agency_is_not_accepted(app, ticket):
    assert check_in(Account(app, "agency", "Rival"), ticket).status_code == 404


@pytest.mark.parametrize("minutes", [24 * 60, -24 * 60])
def test_ticket_for_another_time_is_not_accepted(agency, ticket, screening_id, db, minutes):
    move_show(db, screening_id, minutes)
    response = check_in(agency, ticket)
    assert response.status_code == 409
    assert "is for" in response.json["error"]


def test_used_ticket_cannot_be_cancelled(user, agency, ticket):
    check_in(agency, ticket)
    assert user.delete(f"/api/bookings/{ticket}").status_code == 409


def test_made_up_reference_is_not_accepted(agency, client, ticket):
    assert check_in(agency, "CB-2222222222").status_code == 404
    assert check_in(client, ticket).status_code == 401
