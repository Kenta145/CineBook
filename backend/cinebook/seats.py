"""Seat numbering: rows of ten from the front, A1-A10, B1-B10, ... Z10, AA1, ...

seatLabel() in app.js draws the same layout.
"""
SEATS_PER_ROW = 10
MAX_CAPACITY = 1000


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
