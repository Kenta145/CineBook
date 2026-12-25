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
