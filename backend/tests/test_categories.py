import pytest

from conftest import Account, at
from test_bookings import answer, book, hold, start_payment

ROWS = ["regular", "premium", "recliner"]


def set_rows(venue, rows, agency=None):
    url = f"/api/agency/theaters/{venue.theater_id}/screens/{venue.screen_id}/rows"
    return (agency or venue.agency).put(url, json={"rows": rows})


@pytest.fixture
def venue(agency):
    from conftest import Venue

    venue = Venue(agency, capacity=30)  # rows A, B and C
    assert set_rows(venue, ROWS).status_code == 200
    return venue


@pytest.fixture
def screening_id(venue):
    return venue.schedule(price="200", premium_price="300", recliner_price="500").json["screening_id"]


def show(client, screening_id):
    return client.get(f"/api/screenings/{screening_id}").json


def test_screens_start_with_regular_rows(agency):
    from conftest import Venue

    venue = Venue(agency, capacity=25)
    [screen] = agency.get(f"/api/agency/theaters/{venue.theater_id}/screens").json
    assert screen["rows"] == ["regular"] * 3


def test_rows_are_saved(venue, agency):
    [screen] = agency.get(f"/api/agency/theaters/{venue.theater_id}/screens").json
    assert screen["rows"] == ROWS


@pytest.mark.parametrize("rows", [[], ["regular"], ROWS + ["regular"], ["regular", "vip", "premium"], "abc", None, [1, 2, 3]])
def test_rows_must_match_the_screen(venue, rows):
    assert set_rows(venue, rows).status_code == 400


def test_only_the_owner_can_change_rows(app, venue):
    assert set_rows(venue, ROWS, Account(app, "agency", "Rival")).status_code == 404


def test_show_tells_rows_and_prices(client, screening_id):
    details = show(client, screening_id)
    assert details["rows"] == ROWS
    assert details["prices"] == {"regular": "200.00", "premium": "300.00", "recliner": "500.00"}


@pytest.mark.parametrize("missing", ["premium_price", "recliner_price"])
def test_each_type_on_the_screen_needs_a_price(venue, missing):
    prices = {"price": "200", "premium_price": "300", "recliner_price": "500", missing: ""}
    response = venue.schedule(**prices)
    assert response.status_code == 400
    assert missing.split("_")[0] in response.json["error"].lower()


def test_prices_for_types_the_screen_lacks_are_ignored(client, venue):
    set_rows(venue, ["regular"] * 3)
    screening_id = venue.schedule(price="200", premium_price="999").json["screening_id"]
    assert show(client, screening_id)["prices"] == {"regular": "200.00"}


def test_customer_pays_for_the_types_they_chose(user, screening_id):
    hold(user, screening_id, "A1", "B1", "B2", "C1")
    payment = start_payment(user, screening_id).json
    assert payment["amount"] == "1300.00"
    booking = answer(user, payment["reference"]).json
    assert booking["total"] == "1300.00"
    assert booking["seat_details"] == [
        {"seat": "A1", "category": "regular", "price": "200.00"},
        {"seat": "B1", "category": "premium", "price": "300.00"},
        {"seat": "B2", "category": "premium", "price": "300.00"},
        {"seat": "C1", "category": "recliner", "price": "500.00"},
    ]


def test_changing_rows_later_leaves_tickets_and_started_payments_alone(user, venue, screening_id):
    book(user, screening_id, "C1")
    hold(user, screening_id, "C2")
    payment = start_payment(user, screening_id).json["reference"]
    set_rows(venue, ["regular"] * 3)
    paid = answer(user, payment).json
    assert (paid["total"], paid["seat_details"][0]["category"]) == ("500.00", "recliner")
    for booking in user.get("/api/user/bookings").json:
        assert booking["seat_details"][0]["price"] == booking["total"] == "500.00"


def test_new_type_without_its_own_price_costs_the_regular_price(client, user, venue):
    set_rows(venue, ["regular"] * 3)
    screening_id = venue.schedule(price="200").json["screening_id"]
    set_rows(venue, ["regular", "regular", "recliner"])
    assert show(client, screening_id)["prices"] == {"regular": "200.00", "recliner": "200.00"}
    assert book(user, screening_id, "C1").json["total"] == "200.00"


def test_from_price_is_the_cheapest_seat_that_exists(client, venue):
    set_rows(venue, ["recliner", "recliner", "premium"])
    venue.schedule(at(2), price="100", premium_price="350", recliner_price="500")
    [movie] = client.get("/api/movies").json
    assert movie["from_price"] == "350.00"
    details = client.get(f"/api/movies/{venue.movie_id}").json
    assert details["screenings"][0]["from_price"] == "350.00"


def test_sales_by_seat_type(agency, user, screening_id):
    book(user, screening_id, "A1", "B1", "B2")
    assert agency.get("/api/agency/sales").json["categories"] == [
        {"category": "regular", "tickets": 1, "revenue": "200.00"},
        {"category": "premium", "tickets": 2, "revenue": "600.00"},
    ]


def test_agency_show_list_has_the_prices(agency, screening_id):
    [listed] = agency.get("/api/agency/screenings").json
    assert listed["prices"] == {"regular": "200.00", "premium": "300.00", "recliner": "500.00"}
