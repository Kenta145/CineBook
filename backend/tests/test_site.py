import logging

from conftest import TEST_DB, load_schema, make_past


def test_database_script_can_be_run_twice(db):
    load_schema()
    load_schema()
    db.execute("SELECT COUNT(*) AS n FROM cities")
    assert db.fetchone()["n"] == 10


def test_site_is_served_without_exposing_the_backend(client):
    page = client.get("/")
    assert page.status_code == 200 and b"app.js" in page.data
    assert client.get("/app.js").status_code == 200
    assert client.get("/styles.css").status_code == 200
    assert client.get("/backend/app.py").status_code == 404
    assert client.get("/README.md").status_code == 404


def test_page_blocks_injected_scripts(client):
    policy = client.get("/").headers["Content-Security-Policy"]
    assert "script-src 'self'" in policy
    assert "unsafe-inline" not in policy.split("script-src")[1].split(";")[0]


def test_movies_are_listed_only_where_they_are_showing(client, venue, screening_id):
    [movie] = client.get("/movies/by_city/1").json
    assert movie["title"] == "Monsoon"
    assert movie["screenings"][0]["capacity"] == 20
    assert client.get("/movies/by_city/2").json == []
    assert client.get("/movies/by_city/999").status_code == 404


def test_past_shows_are_not_listed(client, venue, screening_id, db):
    make_past(db, screening_id)
    assert client.get("/movies/by_city/1").json == []
    assert client.get(f"/movies/{venue.movie_id}").json["screenings"] == []


def test_movie_can_be_opened_without_choosing_a_city(client, venue, screening_id):
    movie = client.get(f"/movies/{venue.movie_id}").json
    assert movie["screenings"][0]["city_name"] == "Mumbai"
    assert client.get(f"/movies/{venue.movie_id}?city_id=2").json["screenings"] == []
    assert client.get("/movies/999999").status_code == 404


def test_errors_are_json_and_hide_internals(client, monkeypatch, app, caplog):
    assert client.get("/nope").json["error"]
    assert client.post("/user/login", data="not json").status_code in (400, 415)
    assert client.post("/user/login", json=["list"]).status_code == 400
    monkeypatch.setitem(app.view_functions, "public.cities", lambda: 1 / 0)
    with caplog.at_level(logging.ERROR):
        response = client.get("/cities")
    assert response.status_code == 500
    assert "division" not in response.text
    assert "division" in caplog.text


def test_health_check(client):
    assert client.get("/healthz").json == {"status": "ok"}


def test_tests_use_their_own_database(app):
    assert app.config["MYSQL_DB"] == TEST_DB


def test_now_showing_leaves_out_movies_without_shows(client, venue, screening_id):
    venue.add_movie("Shelved")
    assert len(client.get("/movies").json) == 2
    assert [m["title"] for m in client.get("/movies?showing=1").json] == ["Monsoon"]
