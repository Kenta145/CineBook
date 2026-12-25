from pathlib import Path

from flask import Blueprint, jsonify, request, send_from_directory

from . import clock
from .db import transaction
from .errors import ApiError

blueprint = Blueprint("public", __name__)

SITE = Path(__file__).resolve().parents[2]
ICONS = "https://cdnjs.cloudflare.com"
CONTENT_POLICY = "; ".join(
    [
        "default-src 'self'",
        "script-src 'self'",
        f"style-src 'self' 'unsafe-inline' {ICONS}",
        f"font-src {ICONS}",
        "img-src 'self' data: https: http:",  # agencies link posters from anywhere
        "object-src 'none'",
        "base-uri 'none'",
        "form-action 'self'",
        "frame-ancestors 'none'",
    ]
)

UPCOMING_SHOWS = """
    SELECT scr.movie_id, scr.screening_id, scr.start_time, scr.end_time, scr.price,
           s.screen_id, s.screen_number, s.capacity,
           t.theater_id, t.name AS theater_name, t.address AS theater_address,
           c.name AS city_name
    FROM screenings scr
    JOIN screens s ON scr.screen_id = s.screen_id
    JOIN theaters t ON s.theater_id = t.theater_id
    JOIN cities c ON t.city_id = c.city_id
    WHERE scr.start_time > %s
"""


@blueprint.get("/")
@blueprint.get("/index.html")
def index():
    response = send_from_directory(SITE, "index.html")
    response.headers["Content-Security-Policy"] = CONTENT_POLICY
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


# Named one by one so that nothing else in the project folder is ever served.
@blueprint.get("/app.js")
def script():
    return send_from_directory(SITE, "app.js")


@blueprint.get("/styles.css")
def styles():
    return send_from_directory(SITE, "styles.css")


@blueprint.get("/healthz")
def health():
    with transaction() as cursor:
        cursor.execute("SELECT 1")
    return jsonify(status="ok")


@blueprint.get("/cities")
def cities():
    with transaction() as cursor:
        cursor.execute("SELECT city_id, name FROM cities ORDER BY city_id")
        return jsonify(cursor.fetchall())


@blueprint.get("/movies")
def movies():
    with transaction() as cursor:
        cursor.execute("SELECT * FROM movies ORDER BY title")
        return jsonify(cursor.fetchall())


@blueprint.get("/movies/<int:movie_id>")
def movie_details(movie_id):
    city_id = request.args.get("city_id", type=int)
    with transaction() as cursor:
        cursor.execute("SELECT * FROM movies WHERE movie_id = %s", (movie_id,))
        movie = cursor.fetchone()
        if not movie:
            raise ApiError(404, "Movie not found")
        query, values = UPCOMING_SHOWS + " AND scr.movie_id = %s", [clock.now(), movie_id]
        if city_id:
            query += " AND t.city_id = %s"
            values.append(city_id)
        cursor.execute(query + " ORDER BY scr.start_time", values)
        movie["screenings"] = cursor.fetchall()
    return jsonify(movie)


@blueprint.get("/movies/by_city/<int:city_id>")
def movies_by_city(city_id):
    with transaction() as cursor:
        cursor.execute("SELECT city_id FROM cities WHERE city_id = %s", (city_id,))
        if not cursor.fetchone():
            raise ApiError(404, "City not found")

        cursor.execute(UPCOMING_SHOWS + " AND t.city_id = %s ORDER BY scr.start_time", (clock.now(), city_id))
        shows = {}
        for show in cursor.fetchall():
            shows.setdefault(show["movie_id"], []).append(show)
        if not shows:
            return jsonify([])

        placeholders = ", ".join(["%s"] * len(shows))
        cursor.execute(f"SELECT * FROM movies WHERE movie_id IN ({placeholders}) ORDER BY title", tuple(shows))
        found = cursor.fetchall()
    return jsonify([{**movie, "screenings": shows[movie["movie_id"]]} for movie in found])


@blueprint.get("/screenings/<int:screening_id>/booked_seats")
def booked_seats(screening_id):
    with transaction() as cursor:
        cursor.execute(
            "SELECT seat_number FROM bookings WHERE screening_id = %s ORDER BY seat_number", (screening_id,)
        )
        return jsonify([row["seat_number"] for row in cursor.fetchall()])
