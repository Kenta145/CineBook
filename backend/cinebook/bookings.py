from flask import Blueprint, jsonify, session

from . import clock, seats
from .auth import login_required
from .db import transaction
from .errors import ApiError
from .validation import integer, json_body

blueprint = Blueprint("bookings", __name__)

MAX_SEATS_PER_BOOKING = 10


def requested_seats(data):
    chosen = data.get("seats")
    if not isinstance(chosen, list) or not all(isinstance(seat, str) for seat in chosen):
        raise ApiError(400, "Seats must be a list like [\"A1\", \"A2\"].")
    if not 1 <= len(chosen) <= MAX_SEATS_PER_BOOKING:
        raise ApiError(400, f"Choose between 1 and {MAX_SEATS_PER_BOOKING} seats.")
    if len(set(chosen)) != len(chosen):
        raise ApiError(400, "Each seat can only be chosen once.")
    return chosen


@blueprint.post("/bookings")
@login_required("user")
def create_booking():
    data = json_body()
    screening_id = integer(data, "screening_id", "Showtime")
    chosen = requested_seats(data)

    with transaction() as cursor:
        # Locking the show makes bookings for it take turns, so two people
        # can never both see a seat as free.
        cursor.execute(
            "SELECT screen_id, start_time FROM screenings WHERE screening_id = %s FOR UPDATE", (screening_id,)
        )
        show = cursor.fetchone()
        if not show:
            raise ApiError(404, "This show no longer exists.")
        if show["start_time"] <= clock.now():
            raise ApiError(409, "This show has already started.")

        cursor.execute("SELECT capacity FROM screens WHERE screen_id = %s", (show["screen_id"],))
        unknown = set(chosen) - set(seats.labels(cursor.fetchone()["capacity"]))
        if unknown:
            raise ApiError(400, f"No such seat on this screen: {', '.join(sorted(unknown))}")

        cursor.execute("SELECT seat_number FROM bookings WHERE screening_id = %s", (screening_id,))
        taken = {row["seat_number"] for row in cursor.fetchall()} & set(chosen)
        if taken:
            raise ApiError(409, f"Already booked: {', '.join(sorted(taken))}. Please choose other seats.")

        booking_ids = []
        for seat in chosen:
            cursor.execute(
                "INSERT INTO bookings (user_id, screening_id, seat_number) VALUES (%s, %s, %s)",
                (session["user_id"], screening_id, seat),
            )
            booking_ids.append(cursor.lastrowid)
    return jsonify(message="Booking created successfully!", booking_ids=booking_ids), 201


@blueprint.delete("/bookings/<int:booking_id>")
@login_required("user")
def cancel_booking(booking_id):
    with transaction() as cursor:
        cursor.execute(
            "DELETE FROM bookings WHERE booking_id = %s AND user_id = %s", (booking_id, session["user_id"])
        )
        if not cursor.rowcount:
            raise ApiError(404, "Booking not found")
    return jsonify(message="Booking canceled successfully!")


@blueprint.get("/user/bookings")
@login_required("user")
def user_bookings():
    with transaction() as cursor:
        cursor.execute(
            """SELECT b.booking_id, b.seat_number, b.booking_time, scr.start_time, scr.price,
                      m.title AS movie_title, m.poster_url, t.name AS theater_name
               FROM bookings b
               JOIN screenings scr ON b.screening_id = scr.screening_id
               JOIN movies m ON scr.movie_id = m.movie_id
               JOIN screens s ON scr.screen_id = s.screen_id
               JOIN theaters t ON s.theater_id = t.theater_id
               WHERE b.user_id = %s
               ORDER BY b.booking_time DESC, b.booking_id""",
            (session["user_id"],),
        )
        return jsonify(cursor.fetchall())
