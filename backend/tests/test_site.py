import logging

import pytest

from conftest import TEST_DB, load_schema, make_past


def test_database_script_can_be_run_twice(db):
    load_schema()
    load_schema()
    db.execute("SELECT COUNT(*) AS n FROM cities")
    assert db.fetchone()["n"] == 10


@pytest.fixture
def built_site(app, tmp_path):
    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text("<title>CineBook</title>")
    (tmp_path / "assets" / "main-abc123.js").write_text("1")
    before = app.config.get("SITE_FOLDER")
    app.config["SITE_FOLDER"] = tmp_path
    yield
    app.config["SITE_FOLDER"] = before


def test_every_page_address_opens_the_site(client, built_site):
    for address in ("/", "/movies/5", "/manage/shows"):
        page = client.get(address)
        assert page.status_code == 200 and "CineBook" in page.text, address
    assert client.get("/assets/main-abc123.js").text == "1"


def test_files_outside_the_site_are_not_served(client, built_site):
    for address in ("/assets/missing.js", "/backend/app.py", "/../app.py", "/%2e%2e/app.py"):
        assert client.get(address).status_code == 404, address


def test_missing_build_is_explained(client, app, built_site, tmp_path):
    app.config["SITE_FOLDER"] = tmp_path / "nowhere"
    response = client.get("/")
    assert response.status_code == 503
    assert "npm run build" in response.json["error"]


def test_page_blocks_injected_scripts_and_styles(client, built_site):
    headers = client.get("/").headers
    assert "default-src 'self'" in headers["Content-Security-Policy"]
    assert "unsafe" not in headers["Content-Security-Policy"]
    assert headers["Cache-Control"] == "no-cache"
    assert "immutable" in client.get("/assets/main-abc123.js").headers["Cache-Control"]


def test_movie_list_has_what_the_filters_need(client, venue):
    venue.schedule("2030-01-10T10:00", price="300")
    venue.schedule("2030-01-10T18:00", price="250")
    venue.schedule("2030-01-12T10:00", price="280")
    venue.add_movie("Shelved")
    [movie] = client.get("/api/movies").json
    assert movie["title"] == "Monsoon"
    assert movie["show_dates"] == ["2030-01-10", "2030-01-12"]
    assert movie["from_price"] == "250.00"


def test_movies_are_listed_only_where_they_are_showing(client, screening_id):
    assert len(client.get("/api/movies?city_id=1").json) == 1
    assert client.get("/api/movies?city_id=2").json == []
    assert client.get("/api/movies?city_id=999").status_code == 404


def test_coming_soon_lists_unreleased_movies_without_shows(client, venue, screening_id):
    venue.add_movie("Next Year", release_date="2099-05-01", language="Tamil")
    venue.add_movie("Sooner", release_date="2098-01-01")
    venue.add_movie("Already Out", release_date="2020-01-01")
    venue.add_movie("No Date")
    soon = client.get("/api/movies/coming-soon").json
    assert [(m["title"], m["release_date"]) for m in soon] == [("Sooner", "2098-01-01"), ("Next Year", "2099-05-01")]
    assert soon[1]["language"] == "Tamil"


def test_unreleased_movie_already_on_sale_is_now_showing(client, venue):
    movie_id = venue.add_movie("Advance", release_date="2099-05-01")
    venue.schedule("2099-05-01T10:00", movie_id=movie_id)
    assert client.get("/api/movies/coming-soon").json == []
    assert [m["title"] for m in client.get("/api/movies").json] == ["Advance"]


def test_coming_soon_follows_the_city_and_the_agency_catalog(client, agency, venue):
    movie_id = venue.add_movie("Next Year", release_date="2099-05-01")
    assert len(client.get("/api/movies/coming-soon?city_id=1").json) == 1
    assert client.get("/api/movies/coming-soon?city_id=2").json == []
    agency.delete(f"/api/agency/movies/{movie_id}")
    assert client.get("/api/movies/coming-soon").json == []


def test_past_shows_are_not_listed(client, venue, screening_id, db):
    make_past(db, screening_id)
    assert client.get("/api/movies").json == []
    assert client.get(f"/api/movies/{venue.movie_id}").json["screenings"] == []


def test_movie_can_be_opened_without_choosing_a_city(client, venue, screening_id):
    movie = client.get(f"/api/movies/{venue.movie_id}").json
    assert movie["screenings"][0]["city_name"] == "Mumbai"
    assert client.get(f"/api/movies/{venue.movie_id}?city_id=2").json["screenings"] == []
    assert client.get("/api/movies/999999").status_code == 404


def test_show_can_be_opened_by_its_address(client, venue):
    screening_id = venue.schedule("2030-01-10T10:00").json["screening_id"]
    show = client.get(f"/api/screenings/{screening_id}").json
    assert (show["movie_title"], show["theater_name"], show["city_name"]) == ("Monsoon", "Galaxy Bandra", "Mumbai")
    assert (show["start_time"], show["prices"], show["capacity"]) == ("2030-01-10T10:00:00", {"regular": "250.00"}, 20)
    assert client.get("/api/screenings/999999").status_code == 404


def test_errors_are_json_and_hide_internals(client, monkeypatch, app, caplog):
    assert client.get("/api/nope").json["error"]
    assert client.post("/api/user/login", data="not json").status_code in (400, 415)
    assert client.post("/api/user/login", json=["list"]).status_code == 400
    monkeypatch.setitem(app.view_functions, "public.cities", lambda: 1 / 0)
    with caplog.at_level(logging.ERROR):
        response = client.get("/api/cities")
    assert response.status_code == 500
    assert "division" not in response.text
    assert "division" in caplog.text


def test_health_check(client):
    assert client.get("/api/healthz").json == {"status": "ok"}


def test_tests_use_their_own_database(app):
    assert app.config["MYSQL_DB"] == TEST_DB


def test_theaters_list_what_they_are_showing(client, venue, screening_id):
    second = venue.add_movie("Second", genre="Comedy")
    venue.schedule("2030-01-10T10:00", movie_id=second)
    venue.schedule("2030-01-11T10:00", movie_id=second)
    [theater] = client.get("/api/theaters").json
    assert (theater["name"], theater["address"], theater["city_name"]) == ("Galaxy Bandra", "Hill Road", "Mumbai")
    assert [(m["title"], m["genre"]) for m in theater["movies"]] == [("Monsoon", None), ("Second", "Comedy")]
    assert len(client.get("/api/theaters?city_id=1").json) == 1
    assert client.get("/api/theaters?city_id=2").json == []


def test_theaters_without_upcoming_shows_are_left_out(client, venue, screening_id, db):
    make_past(db, screening_id)
    assert client.get("/api/theaters").json == []
