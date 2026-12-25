import io
from datetime import timedelta

import segno
from flask import Blueprint, Response, jsonify, session

from . import clock, seats, tickets
from .auth import login_required
from .db import transaction
from .errors import ApiError
from .validation import integer, json_body

blueprint = Blueprint("bookings", __name__)

MAX_SEATS_PER_BOOKING = 10
HOLD_TIME = timedelta(minutes=5)


def requested_seats(data):
    chosen = data.get("seats")
    if not isinstance(chosen, list) or not all(isinstance(seat, str) for seat in chosen):
        raise ApiError(400, "Seats must be a list like [\"A1\", \"A2\"].")
    if not 1 <= len(chosen) <= MAX_SEATS_PER_BOOKING:
        raise ApiError(400, f"Choose between 1 and {MAX_SEATS_PER_BOOKING} seats.")
    if len(set(chosen)) != len(chosen):
        raise ApiError(400, "Each seat can only be chosen once.")
    return chosen


def claim(cursor, screening_id, chosen):
    """Lock the show and make sure this customer may have these seats.

    The lock makes everyone choosing seats for the same show take turns, so two
    people can never both see a seat as free. It clears the customer's own holds
    on the show: the caller replaces them with a new hold or a booking.
    """
    cursor.execute(
        "SELECT screen_id, start_time, price FROM screenings WHERE screening_id = %s FOR UPDATE", (screening_id,)
    )
    show = cursor.fetchone()
    if not show:
        raise ApiError(404, "This show no longer exists.")
    if show["start_time"] <= clock.now():
        raise ApiError(409, "This show has already started.")

    cursor.execute("SELECT capacity FROM screens WHERE screen_id = %s", (show["screen_id"],))
    unknown = set(chosen) - set(seats.labels(cursor.fetchone()["capacity"]))
    if unknown:
        raise ApiError(400, f"No such seat on this screen: {', '.join(seats.in_order(unknown))}")

    cursor.execute(
        "DELETE FROM seat_holds WHERE screening_id = %s AND (user_id = %s OR expires_at <= %s)",
        (screening_id, session["user_id"], clock.now()),
    )
    cursor.execute(
        """SELECT seat_number FROM bookings WHERE screening_id = %s
           UNION SELECT seat_number FROM seat_holds WHERE screening_id = %s""",
        (screening_id, screening_id),
    )
    taken = {row["seat_number"] for row in cursor.fetchall()} & set(chosen)
    if taken:
        raise ApiError(409, f"Already taken: {', '.join(seats.in_order(taken))}. Please choose other seats.")
    return show


@blueprint.get("/screenings/<int:screening_id>/seats")
def seat_status(screening_id):
    """Seats that are gone, for the seat map. All others are free."""
    with transaction() as cursor:
        cursor.execute("SELECT 1 FROM screenings WHERE screening_id = %s", (screening_id,))
        if not cursor.fetchone():
            raise ApiError(404, "This show no longer exists.")
        cursor.execute("SELECT seat_number FROM bookings WHERE screening_id = %s", (screening_id,))
        booked = [row["seat_number"] for row in cursor.fetchall()]
        cursor.execute(
            "SELECT seat_number, user_id, expires_at FROM seat_holds WHERE screening_id = %s AND expires_at > %s",
            (screening_id, clock.now()),
        )
        held, yours, seconds_left = [], [], 0
        for row in cursor.fetchall():
            if row["user_id"] == session.get("user_id"):
                yours.append(row["seat_number"])
                seconds_left = max(0, int((row["expires_at"] - clock.now()).total_seconds()))
            else:
                held.append(row["seat_number"])
    return jsonify(
        booked=seats.in_order(booked),
        held=seats.in_order(held),
        yours=seats.in_order(yours),
        seconds_left=seconds_left,
    )


@blueprint.post("/holds")
@login_required("user")
def hold_seats():
    data = json_body()
    screening_id = integer(data, "screening_id", "Showtime")
    chosen = requested_seats(data)
    with transaction() as cursor:
        claim(cursor, screening_id, chosen)
        expires_at = clock.now() + HOLD_TIME
        for seat in chosen:
            cursor.execute(
                "INSERT INTO seat_holds (screening_id, seat_number, user_id, expires_at) VALUES (%s, %s, %s, %s)",
                (screening_id, seat, session["user_id"], expires_at),
            )
    return jsonify(message="Seats held.", seconds_left=int(HOLD_TIME.total_seconds())), 201


@blueprint.delete("/holds/<int:screening_id>")
@login_required("user")
def release_seats(screening_id):
    with transaction() as cursor:
        cursor.execute(
            "DELETE FROM seat_holds WHERE screening_id = %s AND user_id = %s", (screening_id, session["user_id"])
        )
    return jsonify(message="Seats released.")


@blueprint.post("/bookings")
@login_required("user")
def create_booking():
    data = json_body()
    screening_id = integer(data, "screening_id", "Showtime")
    chosen = requested_seats(data)
    reference = tickets.new_reference()
    with transaction() as cursor:
        show = claim(cursor, screening_id, chosen)
        cursor.execute(
            "INSERT INTO orders (reference, user_id, screening_id, total) VALUES (%s, %s, %s, %s)",
            (reference, session["user_id"], screening_id, show["price"] * len(chosen)),
        )
        order_id = cursor.lastrowid
        for seat in chosen:
            cursor.execute(
                "INSERT INTO bookings (order_id, user_id, screening_id, seat_number) VALUES (%s, %s, %s, %s)",
                (order_id, session["user_id"], screening_id, seat),
            )
        booking = tickets.find_one(cursor, "o.order_id = %s", order_id)
    return jsonify(booking), 201


@blueprint.get("/user/bookings")
@login_required("user")
def user_bookings():
    with transaction() as cursor:
        return jsonify(tickets.find(cursor, "o.user_id = %s", session["user_id"]))


@blueprint.get("/bookings/<reference>")
@login_required("user")
def booking_details(reference):
    with transaction() as cursor:
        return jsonify(
            tickets.find_one(cursor, "o.reference = %s AND o.user_id = %s", reference, session["user_id"])
        )


@blueprint.get("/bookings/<reference>/qr.svg")
@login_required("user")
def booking_qr(reference):
    with transaction() as cursor:
        booking = tickets.find_one(cursor, "o.reference = %s AND o.user_id = %s", reference, session["user_id"])
    image = io.BytesIO()
    segno.make(booking["reference"], error="m", micro=False).save(image, kind="svg", scale=6, border=4, light="white")
    return Response(image.getvalue(), mimetype="image/svg+xml", headers={"Cache-Control": "private"})


@blueprint.delete("/bookings/<reference>")
@login_required("user")
def cancel_booking(reference):
    with transaction() as cursor:
        # Locked so that a ticket cannot be cancelled while it is being checked in.
        cursor.execute(
            "SELECT order_id FROM orders WHERE reference = %s AND user_id = %s FOR UPDATE",
            (reference, session["user_id"]),
        )
        order = cursor.fetchone()
        if not order:
            raise ApiError(404, "Booking not found")
        booking = tickets.find_one(cursor, "o.order_id = %s", order["order_id"])
        if booking["checked_in_at"]:
            raise ApiError(409, "This ticket has already been used.")
        if booking["start_time"] <= clock.now():
            raise ApiError(409, "This show has already started, so it can no longer be cancelled.")
        cursor.execute("DELETE FROM orders WHERE order_id = %s", (order["order_id"],))
    return jsonify(message="Booking canceled successfully!")
