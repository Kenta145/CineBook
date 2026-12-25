"""Seat numbering and seat types.

Rows have ten seats and are lettered from the front: A1-A10, B1-B10, ... Z10,
AA1, ... frontend/src/seats.ts draws the same layout. Every row has one type.
"""
import math

SEATS_PER_ROW = 10
MAX_CAPACITY = 1000

# Stored as one letter per row in screens.row_categories.
LETTERS = {"regular": "R", "premium": "P", "recliner": "L"}
CATEGORIES = {letter: name for name, letter in LETTERS.items()}

# The lowest price of a seat type the screen has. For queries where scr is a
# screening and s its screen. Types without their own price cost the regular price.
CHEAPEST = """LEAST(
    IF(LOCATE('R', s.row_categories) OR CHAR_LENGTH(s.row_categories) * 10 < s.capacity, scr.price, 999999999),
    IF(LOCATE('P', s.row_categories), COALESCE(scr.premium_price, scr.price), 999999999),
    IF(LOCATE('L', s.row_categories), COALESCE(scr.recliner_price, scr.price), 999999999))"""


def labels(capacity):
    return [seat_label(index) for index in range(capacity)]


def seat_label(index):
    row, position = divmod(index, SEATS_PER_ROW)
    letters = ""
    row += 1
    while row:
        row, letter = divmod(row - 1, 26)
        letters = chr(65 + letter) + letters
    return f"{letters}{position + 1}"


def in_order(seat_numbers):
    """Front to back, so that A2 comes before A10 and Z1 before AA1."""

    def position(seat):
        row = seat.rstrip("0123456789")
        return len(row), row, int(seat[len(row):] or 0)

    return sorted(seat_numbers, key=position)


def row_count(capacity):
    return math.ceil(capacity / SEATS_PER_ROW)


def row_categories(screen):
    """The type of each row, front to back."""
    letters = screen["row_categories"].ljust(row_count(screen["capacity"]), "R")
    return [CATEGORIES[letter] for letter in letters[: row_count(screen["capacity"])]]


def prices(show):
    """What each seat type on this show's screen costs, the regular ones first."""
    own = {"regular": show["price"], "premium": show["premium_price"], "recliner": show["recliner_price"]}
    present = set(row_categories(show))
    return {name: show["price"] if price is None else price for name, price in own.items() if name in present}


def priced(show):
    """Every seat of a show with its type and price."""
    rows, cost = row_categories(show), prices(show)
    found = {}
    for index, seat in enumerate(labels(show["capacity"])):
        category = rows[index // SEATS_PER_ROW]
        found[seat] = {"seat": seat, "category": category, "price": cost[category]}
    return found
