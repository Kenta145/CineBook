import pytest

from conftest import Account, at, make_past
from test_bookings import answer, book, hold, start_payment


def set_formats(venue, formats, agency=None):
    url = f"/api/agency/theaters/{venue.theater_id}/screens/{venue.screen_id}/formats"
    return (agency or venue.agency).put(url, json={"formats": formats})


def edit(venue, screening_id, agency=None, **changes):
    body = {"start_time": at(1), "price": "250", "format": "2D", "language": "", **changes}
    return (agency or venue.agency).put(f"/api/agency/screenings/{screening_id}", json=body)


def show(client, screening_id):
    return client.get(f"/api/screenings/{screening_id}").json


# --- Formats and languages ---


def test_screens_start_with_2d_and_can_offer_more(agency, venue):
    url = f"/api/agency/theaters/{venue.theater_id}/screens"
    assert agency.get(url).json[0]["formats"] == ["2D"]
    assert set_formats(venue, ["IMAX", "2D"]).status_code == 200
    assert agency.get(url).json[0]["formats"] == ["2D", "IMAX"]


def test_formats_can_be_chosen_when_adding_a_screen(agency, venue):
    url = f"/api/agency/theaters/{venue.theater_id}/screens"
    assert agency.post(url, json={"screen_number": 2, "formats": ["3D"]}).status_code == 201
    assert agency.get(url).json[1]["formats"] == ["3D"]


@pytest.mark.parametrize("formats", [[], ["5D"], "2D", None, ["2D", "2D"], [2]])
def test_bad_formats_are_rejected(venue, formats):
    assert set_formats(venue, formats).status_code == 400


def test_only_the_owner_can_change_formats(app, venue):
    assert set_formats(venue, ["3D"], Account(app, "agency", "Rival")).status_code == 404


def test_show_has_a_format_and_a_language(client, venue):
    set_formats(venue, ["2D", "3D"])
    screening_id = venue.schedule(format="3D", language="Tamil").json["screening_id"]
    assert (show(client, screening_id)["format"], show(client, screening_id)["language"]) == ("3D", "Tamil")


def test_show_defaults_to_the_first_format_and_the_language_of_the_movie(client, venue):
    movie_id = venue.add_movie("Original", language="Hindi")
    screening_id = venue.schedule(movie_id=movie_id).json["screening_id"]
    assert (show(client, screening_id)["format"], show(client, screening_id)["language"]) == ("2D", "Hindi")


def test_screen_must_support_the_format(venue):
    response = venue.schedule(format="IMAX")
    assert response.status_code == 400
    assert "2D" in response.json["error"]


def test_movie_list_has_the_languages_and_formats_on_sale(client, venue):
    set_formats(venue, ["2D", "3D"])
    venue.schedule(at(1), format="3D", language="Tamil")
    venue.schedule(at(2), format="2D", language="Hindi")
    venue.schedule(at(3), format="2D", language="Tamil")
    [movie] = client.get("/api/movies").json
    assert (movie["languages"], movie["formats"]) == (["Hindi", "Tamil"], ["2D", "3D"])


def test_ticket_tells_format_and_language(user, venue):
    screening_id = venue.schedule(language="Tamil").json["screening_id"]
    ticket = book(user, screening_id, "A1").json
    assert (ticket["format"], ticket["language"], ticket["rescheduled_from"]) == ("2D", "Tamil", None)


# --- Editing ---


def test_show_can_be_edited(client, venue, screening_id):
    set_formats(venue, ["2D", "3D"])
    assert edit(venue, screening_id, start_time="2030-02-01T12:00", price="300", format="3D", language="Tamil").status_code == 200
    changed = show(client, screening_id)
    assert (changed["start_time"], changed["end_time"]) == ("2030-02-01T12:00:00", "2030-02-01T14:10:00")
    assert (changed["prices"], changed["format"], changed["language"]) == ({"regular": "300.00"}, "3D", "Tamil")


def test_editing_can_add_prices_for_new_seat_types(client, venue, screening_id):
    venue.agency.put(
        f"/api/agency/theaters/{venue.theater_id}/screens/{venue.screen_id}/rows", json={"rows": ["regular", "premium"]}
    )
    assert edit(venue, screening_id).status_code == 400
    assert edit(venue, screening_id, premium_price="400").status_code == 200
    assert show(client, screening_id)["prices"] == {"regular": "250.00", "premium": "400.00"}


def test_show_can_move_within_its_own_slot_but_not_onto_another(venue):
    first = venue.schedule(at(1, 12)).json["screening_id"]
    venue.schedule(at(1, 18))
    assert edit(venue, first, start_time=at(1, 13)).status_code == 200
    assert edit(venue, first, start_time=at(1, 17)).status_code == 409


@pytest.mark.parametrize("changes", [{"start_time": "2020-01-01T10:00"}, {"price": "0"}, {"format": "IMAX"}, {"language": "x" * 51}])
def test_bad_changes_are_rejected(venue, screening_id, changes):
    assert edit(venue, screening_id, **changes).status_code == 400


def test_started_show_cannot_be_edited(venue, screening_id, db):
    make_past(db, screening_id)
    assert edit(venue, screening_id).status_code == 409


def test_only_the_owner_can_edit(app, venue, screening_id):
    assert edit(venue, screening_id, Account(app, "agency", "Rival")).status_code == 404
    assert edit(venue, 999999).status_code == 404


def test_customers_see_that_their_show_moved(user, venue):
    screening_id = venue.schedule("2030-01-10T10:00").json["screening_id"]
    book(user, screening_id, "A1")
    edit(venue, screening_id, start_time="2030-01-10T12:00")
    edit(venue, screening_id, start_time="2030-01-11T09:00")
    [ticket] = user.get("/api/user/bookings").json
    assert (ticket["start_time"], ticket["rescheduled_from"]) == ("2030-01-11T09:00:00", "2030-01-10T10:00:00")
    edit(venue, screening_id, start_time="2030-01-10T10:00")
    assert user.get("/api/user/bookings").json[0]["rescheduled_from"] is None


def test_tickets_bought_after_the_move_are_not_marked(user, venue):
    screening_id = venue.schedule("2030-01-10T10:00").json["screening_id"]
    edit(venue, screening_id, start_time="2030-01-10T12:00")
    assert book(user, screening_id, "A1").json["rescheduled_from"] is None


def test_price_change_leaves_sold_tickets_alone(user, venue, screening_id):
    book(user, screening_id, "A1")
    edit(venue, screening_id, price="900")
    [ticket] = user.get("/api/user/bookings").json
    assert (ticket["total"], ticket["rescheduled_from"]) == ("250.00", None)


def test_moving_a_show_stops_checkouts_in_progress(user, venue, screening_id):
    hold(user, screening_id, "A1")
    payment = start_payment(user, screening_id).json["reference"]
    edit(venue, screening_id, start_time=at(2))
    assert user.get(f"/api/screenings/{screening_id}/seats").json["yours"] == []
    assert answer(user, payment).status_code == 409
    assert user.get("/api/user/bookings").json == []


def test_refund_shows_the_new_time(user, venue):
    screening_id = venue.schedule("2030-01-10T10:00").json["screening_id"]
    reference = book(user, screening_id, "A1").json["reference"]
    edit(venue, screening_id, start_time="2030-01-10T12:00")
    user.delete(f"/api/bookings/{reference}")
    assert user.get("/api/user/refunds").json[0]["start_time"] == "2030-01-10T12:00:00"
