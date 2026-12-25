from datetime import timedelta

from cinebook import clock
from conftest import Account, Venue, at
from test_bookings import book


def sales(agency, days=30):
    return agency.get(f"/api/agency/sales?days={days}").json


def test_sales_add_up(agency, venue, user):
    first = venue.schedule(at(1)).json["screening_id"]
    second = venue.schedule(at(2), price="300").json["screening_id"]
    book(user, first, "A1", "A2")
    book(user, second, "A1")
    report = sales(agency)
    assert (report["revenue"], report["tickets"], report["bookings"]) == ("800.00", 3, 2)
    assert report["movies"] == [{"title": "Monsoon", "tickets": 3, "revenue": "800.00"}]
    assert [(s["sold"], s["capacity"]) for s in report["upcoming"]] == [(2, 20), (1, 20)]


def test_every_day_is_listed_even_without_sales(agency, venue, user, screening_id):
    book(user, screening_id, "A1")
    days = sales(agency, 7)["days"]
    today = clock.now().date()
    assert [d["date"] for d in days] == [(today - timedelta(days=n)).isoformat() for n in range(6, -1, -1)]
    assert [d["revenue"] for d in days] == ["0.00"] * 6 + ["250.00"]


def test_older_sales_are_left_out_of_the_period(agency, user, screening_id, db):
    book(user, screening_id, "A1")
    db.execute("UPDATE orders SET created_at = %s", (clock.now() - timedelta(days=8),))
    assert sales(agency, 7)["revenue"] == "0.00"
    assert sales(agency, 30)["revenue"] == "250.00"


def test_cancelled_bookings_do_not_count(agency, user, screening_id):
    reference = book(user, screening_id, "A1").json["reference"]
    user.delete(f"/api/bookings/{reference}")
    assert sales(agency)["revenue"] == "0.00"


def test_agencies_only_see_their_own_sales(app, client, agency, user, screening_id):
    book(user, screening_id, "A1")
    rival = Venue(Account(app, "agency", "Rival"))
    rival.schedule()
    assert sales(rival.agency)["revenue"] == "0.00"
    assert client.get("/api/agency/sales").status_code == 401


def test_unusual_periods_are_rejected(agency):
    for days in ("0", "9999", "abc"):
        assert agency.get(f"/api/agency/sales?days={days}").status_code == 400


def test_dashboard_figures_cover_all_upcoming_shows(agency, venue, user):
    first = venue.schedule(at(1)).json["screening_id"]
    venue.schedule(at(2))
    book(user, first, "A1", "A2")
    report = sales(agency)
    assert (report["upcoming_count"], report["occupancy"]) == (2, 5)  # 2 of 40 seats


def test_dashboard_without_shows(agency):
    report = sales(agency)
    assert (report["upcoming_count"], report["occupancy"], report["recent"]) == (0, 0, [])


def test_recent_bookings_come_newest_first_without_customer_details(agency, user, venue):
    for day in range(1, 8):
        book(user, venue.schedule(at(day)).json["screening_id"], "A1", "A2")
    recent = sales(agency)["recent"]
    assert len(recent) == 5
    assert recent[0]["start_time"][:10] == at(7)[:10]
    assert set(recent[0]) == {"movie_title", "theater_name", "start_time", "created_at", "tickets", "total"}
    assert (recent[0]["tickets"], recent[0]["total"]) == (2, "500.00")
