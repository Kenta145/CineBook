import json
import logging


def test_each_request_is_logged_without_private_details(client, caplog):
    with caplog.at_level(logging.INFO, logger="cinebook.requests"):
        response = client.post("/api/user/login?token=hush", json={"email_or_username": "a", "password": "hunter2hunter2"})
    [record] = [r for r in caplog.records if r.name == "cinebook.requests"]
    entry = json.loads(record.getMessage())
    assert (entry["method"], entry["path"], entry["status"]) == ("POST", "/api/user/login", 401)
    assert entry["ms"] >= 0
    assert entry["request_id"] == response.headers["X-Request-ID"]
    assert "hunter2" not in caplog.text and "hush" not in caplog.text


def test_unexpected_error_can_be_found_by_its_request_id(client, app, monkeypatch, caplog):
    monkeypatch.setitem(app.view_functions, "public.cities", lambda: 1 / 0)
    response = client.get("/api/cities")
    assert response.headers["X-Request-ID"] in response.json["error"]
    assert response.headers["X-Request-ID"] in caplog.text


def test_health_checks_are_not_logged(client, caplog):
    with caplog.at_level(logging.INFO, logger="cinebook.requests"):
        client.get("/api/healthz")
    assert not [r for r in caplog.records if r.name == "cinebook.requests"]
