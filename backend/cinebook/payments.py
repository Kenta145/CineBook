"""Payments. The provider is simulated: no money moves and no card is asked for.

The steps are the ones a real provider needs, so one can replace the simulation:
start a payment for the held seats, send the customer to pay, and turn the
payment into a booking once the provider reports that it succeeded. With a real
provider, simulate() becomes the handler for its signed notification, and
tickets.refund() also has to ask the provider to send the money back.
"""
import json

from flask import Blueprint, jsonify, session

from . import clock, discounts, tickets
from .auth import login_required
from .bookings import claim
from .db import transaction
from .errors import ApiError
from .validation import integer, json_body, text

blueprint = Blueprint("payments", __name__)


def describe(payment):
    fields = ("reference", "screening_id", "status", "amount", "movie_title", "theater_name", "start_time", "discount",
              "discount_code")
    return {**{name: payment[name] for name in fields}, "seats": payment["seats"].split(",")}


def find(cursor, reference, lock=False):
    cursor.execute(
        "SELECT * FROM payments WHERE reference = %s AND user_id = %s" + (" FOR UPDATE" if lock else ""),
        (reference, session["user_id"]),
    )
    payment = cursor.fetchone()
    if not payment:
        raise ApiError(404, "Payment not found")
    return payment


@blueprint.post("/payments")
@login_required("user")
def start_payment():
    data = json_body()
    screening_id = integer(data, "screening_id", "Showtime")
    code = text(data, "code", "Code", max_length=20, required=False)
    reference = tickets.new_reference("PY")
    with transaction() as cursor:
        # The show is locked before the code and payments, the order used everywhere.
        cursor.execute("SELECT 1 FROM screenings WHERE screening_id = %s FOR UPDATE", (screening_id,))
        cursor.fetchall()
        discount = discounts.lock(cursor, code) if code else None
        # Kept with the payment, so the customer gets exactly what they were shown.
        details = discounts.held_seats(cursor, screening_id)
        total = sum(detail["price"] for detail in details)
        off = 0
        if discount:
            discounts.require_usable(cursor, discount)
            off = discounts.amount_off(discount, total)
            # Only the newest payment counts, so a code cannot be used twice at once.
            cursor.execute(
                "UPDATE payments SET status = 'declined' WHERE status = 'pending' AND user_id = %s AND discount_id = %s",
                (session["user_id"], discount["discount_id"]),
            )
        cursor.execute(
            """INSERT INTO payments (reference, user_id, screening_id, amount, discount_id, discount_code, discount,
                                     seats, seat_details, movie_title, theater_name, start_time, created_at)
               SELECT %s, %s, scr.screening_id, %s, %s, %s, %s, %s, %s, m.title, t.name, scr.start_time, %s
               FROM screenings scr
               JOIN movies m ON scr.movie_id = m.movie_id
               JOIN screens s ON scr.screen_id = s.screen_id
               JOIN theaters t ON s.theater_id = t.theater_id
               JOIN agencies a ON t.agency_id = a.agency_id
               WHERE scr.screening_id = %s AND a.blocked_at IS NULL""",
            (
                reference,
                session["user_id"],
                total - off,
                discount and discount["discount_id"],
                discount and discount["code"],
                off,
                ",".join(detail["seat"] for detail in details),
                json.dumps(details, default=str),
                clock.now(),
                screening_id,
            ),
        )
        if not cursor.rowcount:
            raise ApiError(409, "This theater is not selling tickets at the moment.")
        payment = find(cursor, reference)
    return jsonify(describe(payment)), 201


@blueprint.get("/payments/<reference>")
@login_required("user")
def payment_details(reference):
    with transaction() as cursor:
        return jsonify(describe(find(cursor, reference)))


@blueprint.post("/payments/<reference>/simulate")
@login_required("user")
def simulate(reference):
    """Stands in for the provider reporting how the payment went."""
    outcome = json_body().get("outcome")
    if outcome not in ("approve", "decline"):
        raise ApiError(400, "Outcome must be approve or decline.")

    with transaction() as cursor:
        screening_id = find(cursor, reference)["screening_id"]

    # A new transaction, which locks the show before the payment. Everything that
    # touches both uses that order, so two requests can never block each other.
    with transaction() as cursor:
        cursor.execute("SELECT 1 FROM screenings WHERE screening_id = %s FOR UPDATE", (screening_id,))
        cursor.fetchall()
        payment = find(cursor, reference, lock=True)

        if payment["status"] == "paid" and outcome == "approve":
            # Reported twice, for example after a double click: same booking.
            return jsonify(tickets.find_one(cursor, "o.order_id = %s", payment["order_id"])), 201
        if payment["status"] != "pending":
            raise ApiError(409, "This payment is already finished. Please start again.")

        if outcome == "decline":
            cursor.execute(
                "UPDATE payments SET status = 'declined' WHERE payment_id = %s", (payment["payment_id"],)
            )
            return jsonify(error="The payment was declined. Nothing was charged."), 402

        if payment["discount_id"] and payment["created_at"] <= clock.now() - discounts.PAYING_TIME:
            # Someone else may have had the last use of the code by now.
            cursor.execute("UPDATE payments SET status = 'declined' WHERE payment_id = %s", (payment["payment_id"],))
            return jsonify(error="This payment has expired. Nothing was charged. Please start again."), 409

        chosen = payment["seats"].split(",")
        try:
            current = claim(cursor, payment["screening_id"], chosen)
        except ApiError as problem:
            # Paid, but the seats went to someone else after the hold ran out.
            cursor.execute(
                """UPDATE payments SET status = 'refunded', refund_reason = 'seats', refunded_at = %s
                   WHERE payment_id = %s""",
                (clock.now(), payment["payment_id"]),
            )
            return jsonify(error=f"{problem.message} Your payment was refunded."), 409

        # Payments started before seat types existed have no details of their own.
        details = json.loads(payment["seat_details"]) if payment["seat_details"] else current
        booking = tickets.create(cursor, session["user_id"], payment["screening_id"], details, payment["amount"], payment["discount"])
        cursor.execute(
            """UPDATE payments SET status = 'paid', order_id = (SELECT order_id FROM orders WHERE reference = %s)
               WHERE payment_id = %s""",
            (booking["reference"], payment["payment_id"]),
        )
    return jsonify(booking), 201


@blueprint.get("/user/refunds")
@login_required("user")
def refunds():
    with transaction() as cursor:
        cursor.execute(
            """SELECT * FROM payments WHERE user_id = %s AND status = 'refunded'
               ORDER BY refunded_at DESC, payment_id DESC LIMIT 50""",
            (session["user_id"],),
        )
        return jsonify(
            [{**describe(row), "reason": row["refund_reason"], "refunded_at": row["refunded_at"]}
             for row in cursor.fetchall()]
        )
