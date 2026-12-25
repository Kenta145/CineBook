from datetime import datetime, time, timedelta
from decimal import Decimal

from flask import Blueprint, jsonify, request, session

from . import clock
from .auth import login_required
from .db import transaction
from .errors import ApiError

blueprint = Blueprint("sales", __name__, url_prefix="/agency")

MAX_DAYS = 365
NOTHING = Decimal("0.00")
# One row per booking of this agency since a date, with its number of seats.
SOLD = """
    SELECT DATE(o.created_at) AS day, scr.movie_id, o.total,
           (SELECT COUNT(*) FROM bookings b WHERE b.order_id = o.order_id) AS seats
    FROM orders o
    JOIN screenings scr ON o.screening_id = scr.screening_id
    JOIN screens s ON scr.screen_id = s.screen_id
    JOIN theaters t ON s.theater_id = t.theater_id
    WHERE t.agency_id = %s AND o.created_at >= %s
"""


@blueprint.get("/sales")
@login_required("agency")
def report():
    """Sales by the day they were made. Cancelled bookings are not included."""
    days = request.args.get("days", default="30")
    if not days.isdecimal() or not 1 <= int(days) <= MAX_DAYS:
        raise ApiError(400, f"Days must be between 1 and {MAX_DAYS}.")
    today = clock.now().date()
    first = today - timedelta(days=int(days) - 1)
    period = (session["agency_id"], datetime.combine(first, time()))

    with transaction() as cursor:
        cursor.execute(
            f"""SELECT day, SUM(total) AS revenue, SUM(seats) AS tickets, COUNT(*) AS bookings
                FROM ({SOLD}) AS sold GROUP BY day""",
            period,
        )
        by_day = {row["day"]: row for row in cursor.fetchall()}
        cursor.execute(
            f"""SELECT m.title, SUM(sold.seats) AS tickets, SUM(sold.total) AS revenue
                FROM ({SOLD}) AS sold JOIN movies m ON sold.movie_id = m.movie_id
                GROUP BY m.movie_id, m.title ORDER BY revenue DESC, m.title""",
            period,
        )
        movies = [{**row, "tickets": int(row["tickets"])} for row in cursor.fetchall()]
        cursor.execute(
            """SELECT b.category, COUNT(*) AS tickets, SUM(b.price) AS revenue
               FROM bookings b
               JOIN orders o ON b.order_id = o.order_id
               JOIN screenings scr ON o.screening_id = scr.screening_id
               JOIN screens s ON scr.screen_id = s.screen_id
               JOIN theaters t ON s.theater_id = t.theater_id
               WHERE t.agency_id = %s AND o.created_at >= %s
               GROUP BY b.category ORDER BY FIELD(b.category, 'regular', 'premium', 'recliner')""",
            period,
        )
        categories = cursor.fetchall()
        cursor.execute(
            """SELECT scr.screening_id, m.title AS movie_title, t.name AS theater_name, s.screen_number,
                      scr.start_time, s.capacity,
                      (SELECT COUNT(*) FROM bookings b WHERE b.screening_id = scr.screening_id) AS sold
               FROM screenings scr
               JOIN movies m ON scr.movie_id = m.movie_id
               JOIN screens s ON scr.screen_id = s.screen_id
               JOIN theaters t ON s.theater_id = t.theater_id
               WHERE t.agency_id = %s AND scr.start_time > %s
               ORDER BY scr.start_time LIMIT 10""",
            (session["agency_id"], clock.now()),
        )
        upcoming = cursor.fetchall()
        cursor.execute(
            """SELECT COUNT(*) AS shows, SUM(s.capacity) AS seats,
                      SUM((SELECT COUNT(*) FROM bookings b WHERE b.screening_id = scr.screening_id)) AS sold
               FROM screenings scr
               JOIN screens s ON scr.screen_id = s.screen_id
               JOIN theaters t ON s.theater_id = t.theater_id
               WHERE t.agency_id = %s AND scr.start_time > %s""",
            (session["agency_id"], clock.now()),
        )
        ahead = cursor.fetchone()
        cursor.execute(
            """SELECT m.title AS movie_title, t.name AS theater_name, scr.start_time, o.created_at, o.total,
                      (SELECT COUNT(*) FROM bookings b WHERE b.order_id = o.order_id) AS tickets
               FROM orders o
               JOIN screenings scr ON o.screening_id = scr.screening_id
               JOIN movies m ON scr.movie_id = m.movie_id
               JOIN screens s ON scr.screen_id = s.screen_id
               JOIN theaters t ON s.theater_id = t.theater_id
               WHERE t.agency_id = %s ORDER BY o.created_at DESC, o.order_id DESC LIMIT 5""",
            (session["agency_id"],),
        )
        recent = cursor.fetchall()

    calendar = [first + timedelta(days=n) for n in range(int(days))]
    return jsonify(
        revenue=sum((row["revenue"] for row in by_day.values()), NOTHING),
        tickets=int(sum(row["tickets"] for row in by_day.values())),
        bookings=sum(row["bookings"] for row in by_day.values()),
        days=[
            {
                "date": day,
                "revenue": by_day[day]["revenue"] if day in by_day else NOTHING,
                "tickets": int(by_day[day]["tickets"]) if day in by_day else 0,
            }
            for day in calendar
        ],
        movies=movies,
        categories=categories,
        upcoming=upcoming,
        upcoming_count=ahead["shows"],
        occupancy=round(100 * ahead["sold"] / ahead["seats"]) if ahead["seats"] else 0,
        recent=recent,
    )
