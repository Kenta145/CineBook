"""Booking references, and bookings as customers and door staff see them."""
import secrets

from .errors import ApiError
from .seats import in_order

# No 0/O, 1/I/L or U, so a reference survives being read aloud or typed.
ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ"


def new_reference():
    # About 49 random bits. References are also only looked up for a logged-in account.
    return "CB-" + "".join(secrets.choice(ALPHABET) for _ in range(10))


def find(cursor, condition, *values):
    """Bookings matching a condition on o (order), scr, m, s or t, newest first."""
    cursor.execute(
        f"""SELECT o.order_id, o.reference, o.total, o.created_at, o.checked_in_at,
                   scr.screening_id, scr.start_time, scr.end_time, s.screen_number,
                   m.title AS movie_title, m.poster_url,
                   t.name AS theater_name, t.address AS theater_address
            FROM orders o
            JOIN screenings scr ON o.screening_id = scr.screening_id
            JOIN movies m ON scr.movie_id = m.movie_id
            JOIN screens s ON scr.screen_id = s.screen_id
            JOIN theaters t ON s.theater_id = t.theater_id
            WHERE {condition}
            ORDER BY o.order_id DESC""",
        values,
    )
    orders = {order.pop("order_id"): {**order, "seats": []} for order in cursor.fetchall()}
    if orders:
        placeholders = ", ".join(["%s"] * len(orders))
        cursor.execute(
            f"SELECT order_id, seat_number FROM bookings WHERE order_id IN ({placeholders})", tuple(orders)
        )
        for row in cursor.fetchall():
            orders[row["order_id"]]["seats"].append(row["seat_number"])
    for order in orders.values():
        order["seats"] = in_order(order["seats"])
    return list(orders.values())


def find_one(cursor, condition, *values):
    found = find(cursor, condition, *values)
    if not found:
        raise ApiError(404, "Booking not found")
    return found[0]
