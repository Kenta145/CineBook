from datetime import timedelta

from flask import Blueprint, jsonify, session
from mysql.connector import errorcode
from mysql.connector.errors import IntegrityError

from . import clock, seats, tickets
from .auth import login_required
from .db import transaction
from .errors import ApiError
from .public import with_seat_types
from .validation import integer, json_body, local_datetime, optional_date, price, text, web_address

blueprint = Blueprint("agency", __name__, url_prefix="/agency")

DEFAULT_MOVIE_MINUTES = 120
DOORS_OPEN = timedelta(hours=3)  # how long before a show its tickets are accepted


def insert_unique(cursor, query, values, duplicate_message):
    try:
        cursor.execute(query, values)
    except IntegrityError as error:
        if error.errno == errorcode.ER_DUP_ENTRY:
            raise ApiError(409, duplicate_message) from None
        raise
    return cursor.lastrowid


def require_theater(cursor, theater_id):
    cursor.execute(
        "SELECT theater_id FROM theaters WHERE theater_id = %s AND agency_id = %s",
        (theater_id, session["agency_id"]),
    )
    if not cursor.fetchone():
        raise ApiError(404, "Theater not found")


def delete_shows(cursor, condition, value):
    """Delete shows matching a condition on scr or s, and refund their bookings."""
    cursor.execute(
        f"""SELECT scr.screening_id FROM screenings scr JOIN screens s ON scr.screen_id = s.screen_id
            WHERE {condition} FOR UPDATE""",
        (value,),
    )
    shows = tuple(row["screening_id"] for row in cursor.fetchall())
    if not shows:
        return
    placeholders = ", ".join(["%s"] * len(shows))
    # FOR UPDATE reads the latest data, including bookings made a moment ago.
    cursor.execute(f"SELECT order_id FROM orders WHERE screening_id IN ({placeholders}) FOR UPDATE", shows)
    tickets.refund(cursor, "theater", [row["order_id"] for row in cursor.fetchall()])
    cursor.execute(f"DELETE FROM bookings WHERE screening_id IN ({placeholders})", shows)
    cursor.execute(f"DELETE FROM screenings WHERE screening_id IN ({placeholders})", shows)


# --- Movies ---


@blueprint.get("/movies")
@login_required("agency")
def list_movies():
    with transaction() as cursor:
        cursor.execute(
            """SELECT m.* FROM movies m JOIN agency_movies am ON m.movie_id = am.movie_id
               WHERE am.agency_id = %s ORDER BY m.title""",
            (session["agency_id"],),
        )
        return jsonify(cursor.fetchall())


@blueprint.post("/movies")
@login_required("agency")
def add_movie():
    data = json_body()
    movie = (
        text(data, "title", "Movie title"),
        text(data, "description", "Description", max_length=5000, required=False),
        optional_date(data, "release_date", "Release date"),
        text(data, "genre", "Genre", max_length=100, required=False),
        integer(data, "duration_minutes", "Duration", high=1000, required=False),
        web_address(data, "poster_url", "Poster URL"),
        text(data, "language", "Language", max_length=50, required=False),
        web_address(data, "banner_url", "Banner URL"),
    )
    with transaction() as cursor:
        # The catalog is shared: a title another agency added is linked, not copied.
        cursor.execute("SELECT movie_id FROM movies WHERE title = %s", (movie[0],))
        existing = cursor.fetchone()
        if existing:
            movie_id = existing["movie_id"]
        else:
            cursor.execute(
                """INSERT INTO movies (title, description, release_date, genre, duration_minutes, poster_url,
                                       language, banner_url)
                   VALUES (%s, %s, %s, %s, %s, %s, %s, %s)""",
                movie,
            )
            movie_id = cursor.lastrowid
        insert_unique(
            cursor,
            "INSERT INTO agency_movies (agency_id, movie_id) VALUES (%s, %s)",
            (session["agency_id"], movie_id),
            "This movie is already in your catalog",
        )
    return jsonify(message="Movie added to your agency successfully!", movie_id=movie_id), 201


@blueprint.delete("/movies/<int:movie_id>")
@login_required("agency")
def remove_movie(movie_id):
    with transaction() as cursor:
        cursor.execute(
            "DELETE FROM agency_movies WHERE agency_id = %s AND movie_id = %s", (session["agency_id"], movie_id)
        )
        if not cursor.rowcount:
            raise ApiError(404, "Movie not found in your catalog")
    return jsonify(message="Movie removed from your catalog successfully!")


# --- Theaters ---


@blueprint.get("/theaters")
@login_required("agency")
def list_theaters():
    with transaction() as cursor:
        cursor.execute(
            """SELECT t.theater_id, t.name, t.address, c.name AS city_name
               FROM theaters t JOIN cities c ON t.city_id = c.city_id
               WHERE t.agency_id = %s ORDER BY t.theater_id""",
            (session["agency_id"],),
        )
        return jsonify(cursor.fetchall())


@blueprint.post("/theaters")
@login_required("agency")
def add_theater():
    data = json_body()
    name = text(data, "name", "Theater name")
    address = text(data, "address", "Address", max_length=1000)
    city_id = integer(data, "city_id", "City")
    with transaction() as cursor:
        cursor.execute("SELECT city_id FROM cities WHERE city_id = %s", (city_id,))
        if not cursor.fetchone():
            raise ApiError(400, "Choose a city from the list.")
        cursor.execute(
            "INSERT INTO theaters (name, address, city_id, agency_id) VALUES (%s, %s, %s, %s)",
            (name, address, city_id, session["agency_id"]),
        )
        theater_id = cursor.lastrowid
    return jsonify(message="Theater added successfully!", theater_id=theater_id), 201


@blueprint.delete("/theaters/<int:theater_id>")
@login_required("agency")
def delete_theater(theater_id):
    with transaction() as cursor:
        require_theater(cursor, theater_id)
        delete_shows(cursor, "s.theater_id = %s", theater_id)
        cursor.execute("DELETE FROM screens WHERE theater_id = %s", (theater_id,))
        cursor.execute("DELETE FROM theaters WHERE theater_id = %s", (theater_id,))
    return jsonify(message="Theater and all associated screens, screenings, and bookings deleted successfully!")


# --- Screens ---


@blueprint.get("/theaters/<int:theater_id>/screens")
@login_required("agency")
def list_screens(theater_id):
    with transaction() as cursor:
        require_theater(cursor, theater_id)
        cursor.execute(
            """SELECT screen_id, screen_number, capacity, row_categories FROM screens
               WHERE theater_id = %s ORDER BY screen_number""",
            (theater_id,),
        )
        return jsonify([
            {
                "screen_id": screen["screen_id"],
                "screen_number": screen["screen_number"],
                "capacity": screen["capacity"],
                "rows": seats.row_categories(screen),
            }
            for screen in cursor.fetchall()
        ])


@blueprint.post("/theaters/<int:theater_id>/screens")
@login_required("agency")
def add_screen(theater_id):
    data = json_body()
    number = integer(data, "screen_number", "Screen number", high=999)
    capacity = integer(data, "capacity", "Capacity", high=seats.MAX_CAPACITY, default=100, required=False)
    with transaction() as cursor:
        require_theater(cursor, theater_id)
        screen_id = insert_unique(
            cursor,
            "INSERT INTO screens (theater_id, screen_number, capacity, row_categories) VALUES (%s, %s, %s, %s)",
            (theater_id, number, capacity, "R" * seats.row_count(capacity)),
            f"Screen number {number} already exists in this theater",
        )
    return jsonify(message="Screen added successfully!", screen_id=screen_id), 201


@blueprint.put("/theaters/<int:theater_id>/screens/<int:screen_id>/rows")
@login_required("agency")
def set_rows(theater_id, screen_id):
    """Choose the seat type of every row. Tickets already sold stay as they are."""
    rows = json_body().get("rows")
    if not isinstance(rows, list) or not all(isinstance(row, str) and row in seats.LETTERS for row in rows):
        raise ApiError(400, "Each row must be regular, premium or recliner.")
    with transaction() as cursor:
        require_theater(cursor, theater_id)
        cursor.execute(
            "SELECT capacity FROM screens WHERE screen_id = %s AND theater_id = %s FOR UPDATE", (screen_id, theater_id)
        )
        screen = cursor.fetchone()
        if not screen:
            raise ApiError(404, "Screen not found")
        if len(rows) != seats.row_count(screen["capacity"]):
            raise ApiError(400, f"This screen has {seats.row_count(screen['capacity'])} rows.")
        cursor.execute(
            "UPDATE screens SET row_categories = %s WHERE screen_id = %s",
            ("".join(seats.LETTERS[row] for row in rows), screen_id),
        )
    return jsonify(message="Seat types saved.")


@blueprint.delete("/theaters/<int:theater_id>/screens/<int:screen_id>")
@login_required("agency")
def delete_screen(theater_id, screen_id):
    with transaction() as cursor:
        require_theater(cursor, theater_id)
        cursor.execute(
            "SELECT screen_id FROM screens WHERE screen_id = %s AND theater_id = %s", (screen_id, theater_id)
        )
        if not cursor.fetchone():
            raise ApiError(404, "Screen not found")
        delete_shows(cursor, "scr.screen_id = %s", screen_id)
        cursor.execute("DELETE FROM screens WHERE screen_id = %s", (screen_id,))
    return jsonify(message="Screen and all associated screenings and bookings deleted successfully!")


# --- Screenings ---


@blueprint.get("/screenings")
@login_required("agency")
def list_screenings():
    with transaction() as cursor:
        cursor.execute(
            """SELECT scr.screening_id, m.title AS movie_title, s.screen_number, s.capacity, t.theater_id,
                      t.name AS theater_name, scr.start_time, scr.end_time, scr.price,
                      scr.premium_price, scr.recliner_price, s.row_categories, m.movie_id, m.genre, m.poster_url,
                      (SELECT COUNT(*) FROM bookings b WHERE b.screening_id = scr.screening_id) AS sold
               FROM screenings scr
               JOIN movies m ON scr.movie_id = m.movie_id
               JOIN screens s ON scr.screen_id = s.screen_id
               JOIN theaters t ON s.theater_id = t.theater_id
               WHERE t.agency_id = %s ORDER BY scr.start_time""",
            (session["agency_id"],),
        )
        return jsonify([with_seat_types(show) for show in cursor.fetchall()])


@blueprint.post("/screenings")
@login_required("agency")
def add_screening():
    data = json_body()
    movie_id = integer(data, "movie_id", "Movie")
    screen_id = integer(data, "screen_id", "Screen")
    start = local_datetime(data, "start_time", "Start time")
    ticket_price = price(data, "price")
    if start <= clock.now():
        raise ApiError(400, "Start time must be in the future.")

    with transaction() as cursor:
        # Locking the screen first makes schedule changes for it take turns,
        # so two overlapping shows cannot be added at the same moment.
        cursor.execute("SELECT * FROM screens WHERE screen_id = %s FOR UPDATE", (screen_id,))
        screen = cursor.fetchone()
        if not screen:
            raise ApiError(404, "Screen not found")
        require_theater(cursor, screen["theater_id"])
        types = set(seats.row_categories(screen))
        extra_prices = [
            price(data, f"{name}_price", f"The {name} price") if name in types else None
            for name in ("premium", "recliner")
        ]

        cursor.execute(
            """SELECT m.duration_minutes FROM movies m JOIN agency_movies am ON m.movie_id = am.movie_id
               WHERE m.movie_id = %s AND am.agency_id = %s""",
            (movie_id, session["agency_id"]),
        )
        movie = cursor.fetchone()
        if not movie:
            raise ApiError(404, "Movie not found in your catalog")
        end = start + timedelta(minutes=movie["duration_minutes"] or DEFAULT_MOVIE_MINUTES)

        cursor.execute(
            """SELECT m.title, scr.start_time, scr.end_time
               FROM screenings scr JOIN movies m ON scr.movie_id = m.movie_id
               WHERE scr.screen_id = %s AND scr.start_time < %s AND scr.end_time > %s LIMIT 1""",
            (screen_id, end, start),
        )
        clash = cursor.fetchone()
        if clash:
            raise ApiError(
                409,
                f"This screen is showing {clash['title']} from "
                f"{clash['start_time']:%d/%m/%Y %H:%M} to {clash['end_time']:%H:%M}.",
            )
        cursor.execute(
            """INSERT INTO screenings (movie_id, screen_id, start_time, end_time, price, premium_price, recliner_price)
               VALUES (%s, %s, %s, %s, %s, %s, %s)""",
            (movie_id, screen_id, start, end, ticket_price, *extra_prices),
        )
        screening_id = cursor.lastrowid
    return jsonify(message="Screening added successfully!", screening_id=screening_id), 201


@blueprint.delete("/screenings/<int:screening_id>")
@login_required("agency")
def delete_screening(screening_id):
    with transaction() as cursor:
        cursor.execute(
            """SELECT scr.screening_id FROM screenings scr
               JOIN screens s ON scr.screen_id = s.screen_id
               JOIN theaters t ON s.theater_id = t.theater_id
               WHERE scr.screening_id = %s AND t.agency_id = %s""",
            (screening_id, session["agency_id"]),
        )
        if not cursor.fetchone():
            raise ApiError(404, "Screening not found")
        delete_shows(cursor, "scr.screening_id = %s", screening_id)
    return jsonify(message="Screening and associated bookings deleted successfully!")


# --- Tickets at the door ---


@blueprint.post("/check-in")
@login_required("agency")
def check_in():
    reference = text(json_body(), "reference", "Ticket number", max_length=50).upper()
    now = clock.now()
    with transaction() as cursor:
        # Locked so that two people showing the same ticket cannot both get in.
        cursor.execute("SELECT order_id FROM orders WHERE reference = %s FOR UPDATE", (reference,))
        order = cursor.fetchone()
        if not order:
            raise ApiError(404, "No such ticket.")
        found = tickets.find(
            cursor, "o.order_id = %s AND t.agency_id = %s", order["order_id"], session["agency_id"]
        )
        if not found:
            raise ApiError(404, "No such ticket.")
        ticket = found[0]
        if ticket["checked_in_at"]:
            raise ApiError(409, f"This ticket was already used on {ticket['checked_in_at']:%d/%m/%Y at %H:%M}.")
        if not ticket["start_time"] - DOORS_OPEN <= now <= ticket["end_time"]:
            raise ApiError(409, f"This ticket is for {ticket['start_time']:%d/%m/%Y at %H:%M}.")
        cursor.execute("UPDATE orders SET checked_in_at = %s WHERE order_id = %s", (now, order["order_id"]))
    return jsonify(ticket)
