"""Booking references, and bookings as customers and door staff see them."""
import secrets

from . import clock
from .errors import ApiError
from .seats import in_order

# No 0/O, 1/I/L or U, so a reference survives being read aloud or typed.
ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ"


def new_reference(prefix="CB"):
    # About 49 random bits. References are also only looked up for a logged-in account.
    return f"{prefix}-" + "".join(secrets.choice(ALPHABET) for _ in range(10))


def create(cursor, user_id, screening_id, seat_details, total, discount=0):
    """Book seats that have already been checked and locked."""
    cursor.execute(
        """INSERT INTO orders (reference, user_id, screening_id, total, discount, created_at)
           VALUES (%s, %s, %s, %s, %s, %s)""",
        (new_reference(), user_id, screening_id, total, discount, clock.now()),
    )
    order_id = cursor.lastrowid
    for detail in seat_details:
        cursor.execute(
            """INSERT INTO bookings (order_id, user_id, screening_id, seat_number, category, price)
               VALUES (%s, %s, %s, %s, %s, %s)""",
            (order_id, user_id, screening_id, detail["seat"], detail["category"], detail["price"]),
        )
    return find_one(cursor, "o.order_id = %s", order_id)


def find(cursor, condition, *values):
    """Bookings matching a condition on o (order), scr, m, s or t, newest first."""
    cursor.execute(
        f"""SELECT o.order_id, o.reference, o.total, o.discount, o.created_at, o.checked_in_at, o.rescheduled_from,
                   scr.screening_id, scr.start_time, scr.end_time, scr.format, scr.language, s.screen_number,
                   scr.movie_id, m.title AS movie_title, m.genre, m.poster_url,
                   t.name AS theater_name, t.address AS theater_address,
                   (SELECT r.rating FROM reviews r
                    WHERE r.user_id = o.user_id AND r.movie_id = scr.movie_id) AS my_rating
            FROM orders o
            JOIN screenings scr ON o.screening_id = scr.screening_id
            JOIN movies m ON scr.movie_id = m.movie_id
            JOIN screens s ON scr.screen_id = s.screen_id
            JOIN theaters t ON s.theater_id = t.theater_id
            WHERE {condition}
            ORDER BY o.order_id DESC""",
        values,
    )
    orders = {order.pop("order_id"): {**order, "seat_details": []} for order in cursor.fetchall()}
    if orders:
        placeholders = ", ".join(["%s"] * len(orders))
        cursor.execute(
            f"SELECT order_id, seat_number, category, price FROM bookings WHERE order_id IN ({placeholders})",
            tuple(orders),
        )
        for row in cursor.fetchall():
            orders[row["order_id"]]["seat_details"].append(
                {"seat": row["seat_number"], "category": row["category"], "price": row["price"]}
            )
    for order in orders.values():
        by_seat = {detail["seat"]: detail for detail in order["seat_details"]}
        order["seats"] = in_order(by_seat)
        order["seat_details"] = [by_seat[seat] for seat in order["seats"]]
    return list(orders.values())


def find_one(cursor, condition, *values):
    found = find(cursor, condition, *values)
    if not found:
        raise ApiError(404, "Booking not found")
    return found[0]


def refund(cursor, reason, order_ids):
    """Record that the money for these bookings goes back. Call before deleting them."""
    if order_ids:
        placeholders = ", ".join(["%s"] * len(order_ids))
        cursor.execute(
            f"""UPDATE payments SET status = 'refunded', refund_reason = %s, refunded_at = %s
                WHERE status = 'paid' AND order_id IN ({placeholders})""",
            (reason, clock.now(), *order_ids),
        )
