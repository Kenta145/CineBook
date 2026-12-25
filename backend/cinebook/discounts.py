"""Discount codes. Admins make them, customers enter them at checkout."""
import re
from datetime import timedelta
from decimal import ROUND_DOWN, Decimal

from flask import Blueprint, jsonify, session
from mysql.connector import errorcode
from mysql.connector.errors import IntegrityError

from . import clock, seats
from .auth import limit_attempts, login_required
from .db import transaction
from .errors import ApiError
from .validation import integer, json_body, optional_date, price, text

blueprint = Blueprint("discounts", __name__)

SMALLEST_PAYMENT = Decimal("1.00")  # payment providers cannot take nothing
# Someone paying with a code keeps their use of it this long.
PAYING_TIME = timedelta(minutes=15)


def amount_off(discount, total):
    if discount["percent"]:
        off = (total * discount["percent"] / 100).quantize(Decimal("0.01"), ROUND_DOWN)
    else:
        off = discount["amount"]
    return max(Decimal("0.00"), min(off, total - SMALLEST_PAYMENT))


def lock(cursor, code):
    """Find a code, and make everyone paying with it take turns, so its limit holds.

    Call this before reading anything without a lock: the database shows a
    transaction the data as it was at its first such read.
    """
    cursor.execute("SELECT * FROM discounts WHERE code = %s AND active FOR UPDATE", (code.upper(),))
    discount = cursor.fetchone()
    if not discount:
        raise ApiError(404, "This code does not exist. Check the spelling.")
    return discount


def require_usable(cursor, discount):
    today = clock.now().date()
    if discount["starts_on"] and discount["starts_on"] > today:
        raise ApiError(409, "This code has not started yet.")
    if discount["ends_on"] and discount["ends_on"] < today:
        raise ApiError(409, "This code has ended.")
    # The customer's own unfinished payments do not count: a new one replaces them.
    cursor.execute(
        """SELECT COUNT(*) AS uses, COALESCE(SUM(user_id = %(user)s), 0) AS own FROM payments
           WHERE discount_id = %(discount)s
             AND (status = 'paid' OR (status = 'pending' AND created_at > %(since)s AND user_id <> %(user)s))""",
        {"user": session["user_id"], "discount": discount["discount_id"], "since": clock.now() - PAYING_TIME},
    )
    used = cursor.fetchone()
    if used["own"]:
        raise ApiError(409, "You have already used this code.")
    if discount["max_uses"] and used["uses"] >= discount["max_uses"]:
        raise ApiError(409, "This code has been used up.")


def held_seats(cursor, screening_id):
    """The seats this customer is holding for a show, with types and prices."""
    cursor.execute(
        "SELECT seat_number FROM seat_holds WHERE screening_id = %s AND user_id = %s AND expires_at > %s",
        (screening_id, session["user_id"], clock.now()),
    )
    held = seats.in_order(row["seat_number"] for row in cursor.fetchall())
    if not held:
        raise ApiError(409, "Your seats are no longer held. Please choose them again.")
    cursor.execute(
        """SELECT scr.price, scr.premium_price, scr.recliner_price, s.capacity, s.row_categories
           FROM screenings scr JOIN screens s ON scr.screen_id = s.screen_id WHERE scr.screening_id = %s""",
        (screening_id,),
    )
    all_seats = seats.priced(cursor.fetchone())
    return [all_seats[seat] for seat in held]


@blueprint.post("/discounts/check")
@login_required("user")
@limit_attempts
def check():
    """What a code would take off the seats being held."""
    data = json_body()
    screening_id = integer(data, "screening_id", "Showtime")
    code = text(data, "code", "Code", max_length=20)
    with transaction() as cursor:
        discount = lock(cursor, code)
        total = sum(detail["price"] for detail in held_seats(cursor, screening_id))
        require_usable(cursor, discount)
    off = amount_off(discount, total)
    return jsonify(code=discount["code"], discount=off, total=total - off)


@blueprint.get("/admin/discounts")
@login_required("admin")
def list_discounts():
    with transaction() as cursor:
        cursor.execute(
            """SELECT d.*, COUNT(p.payment_id) AS uses, COALESCE(SUM(p.discount), 0) AS given
               FROM discounts d LEFT JOIN payments p ON p.discount_id = d.discount_id AND p.status = 'paid'
               GROUP BY d.discount_id ORDER BY d.discount_id DESC"""
        )
        return jsonify([{**row, "active": bool(row["active"])} for row in cursor.fetchall()])


@blueprint.post("/admin/discounts")
@login_required("admin")
def add_discount():
    data = json_body()
    code = text(data, "code", "Code").upper()
    if not re.fullmatch(r"[A-Z0-9]{3,20}", code):
        raise ApiError(400, "A code has 3 to 20 letters and digits, without spaces.")
    percent = integer(data, "percent", "Percent", high=99, required=False)
    amount = price(data, "amount", "Amount") if data.get("amount") not in (None, "") else None
    if (percent is None) == (amount is None):
        raise ApiError(400, "Give either a percent or an amount in rupees.")
    starts_on = optional_date(data, "starts_on", "First day")
    ends_on = optional_date(data, "ends_on", "Last day")
    if starts_on and ends_on and ends_on < starts_on:
        raise ApiError(400, "The last day cannot be before the first day.")
    max_uses = integer(data, "max_uses", "Number of uses", required=False)
    try:
        with transaction() as cursor:
            cursor.execute(
                """INSERT INTO discounts (code, percent, amount, starts_on, ends_on, max_uses, created_at)
                   VALUES (%s, %s, %s, %s, %s, %s, %s)""",
                (code, percent, amount, starts_on, ends_on, max_uses, clock.now()),
            )
            discount_id = cursor.lastrowid
    except IntegrityError as error:
        if error.errno == errorcode.ER_DUP_ENTRY:
            raise ApiError(409, f"The code {code} already exists.") from None
        raise
    return jsonify(message="Discount added.", discount_id=discount_id), 201


@blueprint.put("/admin/discounts/<int:discount_id>")
@login_required("admin")
def switch_discount(discount_id):
    active = json_body().get("active")
    if not isinstance(active, bool):
        raise ApiError(400, "Active must be true or false.")
    with transaction() as cursor:
        cursor.execute("SELECT 1 FROM discounts WHERE discount_id = %s FOR UPDATE", (discount_id,))
        if not cursor.fetchone():
            raise ApiError(404, "Discount not found")
        cursor.execute("UPDATE discounts SET active = %s WHERE discount_id = %s", (active, discount_id))
    return jsonify(message="Discount changed.")
