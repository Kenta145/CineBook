from concurrent.futures import ThreadPoolExecutor

import pytest

from conftest import Account, Venue, at
from test_bookings import book


def test_movie_with_only_a_title_can_be_added(agency):
    form = {"title": "Solo", "description": "", "genre": "", "duration_minutes": "", "poster_url": ""}
    assert agency.post("/api/agency/movies", json=form).status_code == 201
    assert agency.get("/api/agency/movies").json[0]["duration_minutes"] is None


@pytest.mark.parametrize(
    "fields",
    [
        {"title": ""},
        {"title": "x" * 256},
        {"poster_url": "javascript:alert(1)"},
        {"banner_url": "javascript:alert(1)"},
        {"language": "x" * 51},
        {"duration_minutes": "-5"},
        {"duration_minutes": "abc"},
        {"release_date": "someday"},
    ],
)
def test_bad_movie_details_are_rejected(agency, fields):
    assert agency.post("/api/agency/movies", json={"title": "Solo", **fields}).status_code == 400


def test_the_same_movie_twice_is_a_conflict(agency):
    agency.post("/api/agency/movies", json={"title": "Solo"})
    assert agency.post("/api/agency/movies", json={"title": "Solo"}).status_code == 409


def test_show_end_time_comes_from_the_movie_length(venue, agency):
    assert venue.schedule("2030-05-05T18:00").status_code == 201
    show = agency.get("/api/agency/screenings").json[0]
    assert (show["start_time"], show["end_time"]) == ("2030-05-05T18:00:00", "2030-05-05T20:10:00")


@pytest.mark.parametrize("price", ["-5", "0", "abc", "NaN", "Infinity", "", None, "0.001", "1e20"])
def test_bad_price_is_rejected(venue, price):
    assert venue.schedule(price=price).status_code == 400


@pytest.mark.parametrize("start", ["2020-01-01T10:00", "tomorrow", "2030-01-01T10:00:00Z"])
def test_bad_start_time_is_rejected(venue, start):
    assert venue.schedule(start).status_code == 400


def test_overlapping_show_on_one_screen_is_rejected(venue):
    assert venue.schedule(at(hour=18)).status_code == 201
    assert venue.schedule(at(hour=19)).status_code == 409
    assert venue.schedule(at(hour=17)).status_code == 409
    assert venue.schedule(at(hour=21)).status_code == 201


def test_overlap_check_holds_under_simultaneous_requests(app, venue):
    cookie = venue.agency.get_cookie("session").value

    def schedule(_):
        client = app.test_client()
        client.set_cookie("session", cookie)
        body = {"movie_id": venue.movie_id, "screen_id": venue.screen_id, "start_time": at(), "price": "4",
                "end_time": at(hour=20)}
        return client.post("/api/agency/screenings", json=body).status_code

    with ThreadPoolExecutor(8) as pool:
        codes = sorted(pool.map(schedule, range(8)))
    assert codes == [201] + [409] * 7


@pytest.mark.parametrize("body", [{"screen_number": 0}, {"screen_number": 2, "capacity": 0},
                                  {"screen_number": 2, "capacity": 100000}, {"screen_number": "two"}])
def test_bad_screen_details_are_rejected(venue, agency, body):
    assert agency.post(f"/api/agency/theaters/{venue.theater_id}/screens", json=body).status_code == 400


def test_theater_with_screens_shows_and_bookings_can_be_deleted(agency, venue, screening_id, user, db):
    assert book(user, screening_id, "A1").status_code == 201
    assert agency.delete(f"/api/agency/theaters/{venue.theater_id}").status_code == 200
    for table in ("bookings", "screenings", "screens", "theaters"):
        db.execute(f"SELECT COUNT(*) AS n FROM {table}")
        assert db.fetchone()["n"] == 0, table


def test_screen_with_shows_can_be_deleted(agency, venue, screening_id):
    url = f"/api/agency/theaters/{venue.theater_id}/screens"
    assert agency.delete(f"{url}/{venue.screen_id}").status_code == 200
    assert agency.get(url).json == []


def test_deleting_one_theater_leaves_the_others(app, agency, venue, screening_id):
    other = Venue(Account(app, "agency", "Other Cinemas"))
    other.schedule()
    agency.delete(f"/api/agency/theaters/{venue.theater_id}")
    assert len(other.agency.get("/api/agency/screenings").json) == 1


def test_show_can_be_deleted(agency, screening_id):
    assert agency.delete(f"/api/agency/screenings/{screening_id}").status_code == 200
    assert agency.get("/api/agency/screenings").json == []


def test_agencies_cannot_touch_each_others_things(app, venue, screening_id):
    rival = Account(app, "agency", "Rival")
    rival.post("/api/agency/movies", json={"title": "Monsoon"})
    theater = f"/api/agency/theaters/{venue.theater_id}"
    assert rival.get(f"{theater}/screens").status_code == 404
    assert rival.post(f"{theater}/screens", json={"screen_number": 9}).status_code == 404
    assert rival.delete(f"{theater}/screens/{venue.screen_id}").status_code == 404
    assert rival.delete(theater).status_code == 404
    assert rival.delete(f"/api/agency/screenings/{screening_id}").status_code == 404
    body = {"movie_id": venue.movie_id, "screen_id": venue.screen_id, "start_time": at(3), "price": "4",
            "end_time": at(3, 20)}
    assert rival.post("/api/agency/screenings", json=body).status_code == 404


def test_show_list_has_what_the_table_needs(agency, venue, screening_id, user):
    book(user, screening_id, "A1", "A2")
    [show] = agency.get("/api/agency/screenings").json
    assert (show["sold"], show["capacity"], show["movie_id"], show["genre"]) == (2, 20, venue.movie_id, None)
