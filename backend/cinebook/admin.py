"""For the people who look after the whole site."""
import logging

from flask import Blueprint, jsonify, request, session

from . import clock, sales
from .auth import login_required
from .db import transaction
from .errors import ApiError
from .validation import json_body

blueprint = Blueprint("admin", __name__, url_prefix="/admin")
log = logging.getLogger("cinebook.admin")

PAGE_SIZE = 25


@blueprint.get("/report")
@login_required("admin")
def report():
    """The sales report of all agencies together."""
    days = sales.requested_days()
    found = sales.build("TRUE", (), days)
    with transaction() as cursor:
        cursor.execute(
            f"""SELECT a.name, SUM(sold.seats) AS tickets, SUM(sold.total) AS revenue
                FROM ({sales.sold("TRUE")}) AS sold JOIN agencies a ON sold.agency_id = a.agency_id
                GROUP BY a.agency_id, a.name ORDER BY revenue DESC, a.name""",
            (sales.first_moment(days),),
        )
        agencies = [{**row, "tickets": int(row["tickets"])} for row in cursor.fetchall()]
        cursor.execute(
            "SELECT COALESCE(SUM(discount), 0.00) AS given FROM orders WHERE created_at >= %s",
            (sales.first_moment(days),),
        )
        discounts = cursor.fetchone()["given"]
        cursor.execute("SELECT (SELECT COUNT(*) FROM users) AS users, (SELECT COUNT(*) FROM agencies) AS agencies")
        counts = cursor.fetchone()
    return jsonify(
        **found, agencies=agencies, discounts=discounts, user_count=counts["users"], agency_count=counts["agencies"]
    )


def search(table, name, columns):
    """One page of accounts whose name or email contains the search text."""
    page = request.args.get("page", default="1")
    if not page.isdecimal() or not 1 <= int(page) <= 100000:
        raise ApiError(400, "Page must be a number from 1.")
    words = request.args.get("q", "").strip()[:255]
    # INSTR instead of LIKE, so that % and _ are ordinary characters.
    condition = f"(%(words)s = '' OR INSTR(LOWER(x.{name}), LOWER(%(words)s)) OR INSTR(LOWER(x.email), LOWER(%(words)s)))"
    values = {"words": words, "size": PAGE_SIZE, "skip": (int(page) - 1) * PAGE_SIZE}
    with transaction() as cursor:
        cursor.execute(f"SELECT COUNT(*) AS total FROM {table} x WHERE {condition}", {"words": words})
        total = cursor.fetchone()["total"]
        cursor.execute(
            f"""SELECT x.{name} AS name, x.email, x.blocked_at, {columns}
                FROM {table} x WHERE {condition} ORDER BY x.{name}, x.email LIMIT %(size)s OFFSET %(skip)s""",
            values,
        )
        return jsonify(total=total, page_size=PAGE_SIZE, found=cursor.fetchall())


@blueprint.get("/users")
@login_required("admin")
def users():
    return search(
        "users",
        "username",
        """x.user_id AS id,
           (SELECT COUNT(*) FROM orders o WHERE o.user_id = x.user_id) AS bookings,
           (SELECT COALESCE(SUM(o.total), 0.00) FROM orders o WHERE o.user_id = x.user_id) AS spent""",
    )


@blueprint.get("/agencies")
@login_required("admin")
def agencies():
    orders = """FROM orders o
                JOIN screenings scr ON o.screening_id = scr.screening_id
                JOIN screens s ON scr.screen_id = s.screen_id
                JOIN theaters t ON s.theater_id = t.theater_id
                WHERE t.agency_id = x.agency_id"""
    return search(
        "agencies",
        "name",
        f"""x.agency_id AS id,
            (SELECT COUNT(*) FROM theaters t WHERE t.agency_id = x.agency_id) AS theaters,
            (SELECT COUNT(*) {orders}) AS bookings,
            (SELECT COALESCE(SUM(o.total), 0.00) {orders}) AS revenue""",
    )


def set_blocked(table, key, account_id):
    blocked = json_body().get("blocked")
    if not isinstance(blocked, bool):
        raise ApiError(400, "Blocked must be true or false.")
    with transaction() as cursor:
        cursor.execute(f"SELECT 1 FROM {table} WHERE {key} = %s FOR UPDATE", (account_id,))
        if not cursor.fetchone():
            raise ApiError(404, "Account not found")
        cursor.execute(
            f"UPDATE {table} SET blocked_at = %s WHERE {key} = %s", (clock.now() if blocked else None, account_id)
        )
    log.info("Admin %s %s %s %s", session["admin_id"], "blocked" if blocked else "unblocked", table, account_id)
    return jsonify(message="Blocked." if blocked else "Unblocked.")


@blueprint.put("/users/<int:user_id>")
@login_required("admin")
def block_user(user_id):
    return set_blocked("users", "user_id", user_id)


@blueprint.put("/agencies/<int:agency_id>")
@login_required("admin")
def block_agency(agency_id):
    return set_blocked("agencies", "agency_id", agency_id)
