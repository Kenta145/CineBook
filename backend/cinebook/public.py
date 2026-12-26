from flask import Blueprint, jsonify, request

from . import clock, formats, reviews, seats
from .db import transaction
from .errors import ApiError

blueprint = Blueprint("public", __name__)

SHOWS = """
    SELECT scr.movie_id, scr.screening_id, scr.start_time, scr.end_time, scr.price,
           scr.premium_price, scr.recliner_price, scr.format, scr.language,
           s.screen_id, s.screen_number, s.capacity, s.row_categories,
           t.theater_id, t.name AS theater_name, t.address AS theater_address,
           c.name AS city_name
    FROM screenings scr
    JOIN screens s ON scr.screen_id = s.screen_id
    JOIN theaters t ON s.theater_id = t.theater_id
    JOIN cities c ON t.city_id = c.city_id
"""

# Agencies that an admin has blocked cannot sell. t is the theater.
ON_SALE = "t.agency_id NOT IN (SELECT agency_id FROM agencies WHERE blocked_at IS NOT NULL)"

SEATS_LEFT = """s.capacity
    - (SELECT COUNT(*) FROM bookings b WHERE b.screening_id = scr.screening_id)
    - (SELECT COUNT(*) FROM seat_holds h WHERE h.screening_id = scr.screening_id AND h.expires_at > %s)"""


def with_seat_types(show):
    """Swap the stored form of rows and prices for the readable one."""
    stored = ("price", "premium_price", "recliner_price", "row_categories")
    readable = {name: value for name, value in show.items() if name not in stored}
    return {**readable, "rows": seats.row_categories(show), "prices": seats.prices(show)}


@blueprint.get("/healthz")
def health():
    with transaction() as cursor:
        cursor.execute("SELECT 1")
    return jsonify(status="ok")


@blueprint.get("/cities")
def cities():
    with transaction() as cursor:
        cursor.execute("SELECT city_id, name FROM cities ORDER BY name")
        return jsonify(cursor.fetchall())


@blueprint.get("/movies")
def movies():
    """Movies with upcoming shows, optionally in one city."""
    city_id = request.args.get("city_id", type=int)
    condition, values = f"scr.start_time > %s AND {ON_SALE}", [clock.now()]
    if city_id:
        condition += " AND t.city_id = %s"
        values.append(city_id)
    with transaction() as cursor:
        if city_id:
            cursor.execute("SELECT city_id FROM cities WHERE city_id = %s", (city_id,))
            if not cursor.fetchone():
                raise ApiError(404, "City not found")
        cursor.execute(
            f"""SELECT scr.movie_id, DATE(scr.start_time) AS day, MIN({seats.CHEAPEST}) AS price
                FROM screenings scr
                JOIN screens s ON scr.screen_id = s.screen_id
                JOIN theaters t ON s.theater_id = t.theater_id
                WHERE {condition}
                GROUP BY scr.movie_id, DATE(scr.start_time)
                ORDER BY day""",
            values,
        )
        days = {}
        for row in cursor.fetchall():
            days.setdefault(row["movie_id"], []).append(row)
        if not days:
            return jsonify([])
        # Shows can be dubbed, so the languages on sale come from them.
        cursor.execute(
            f"""SELECT DISTINCT scr.movie_id, scr.language, scr.format
                FROM screenings scr
                JOIN screens s ON scr.screen_id = s.screen_id
                JOIN theaters t ON s.theater_id = t.theater_id
                WHERE {condition}""",
            values,
        )
        versions = {}
        for row in cursor.fetchall():
            versions.setdefault(row["movie_id"], []).append(row)
        placeholders = ", ".join(["%s"] * len(days))
        cursor.execute(f"SELECT * FROM movies WHERE movie_id IN ({placeholders}) ORDER BY title", tuple(days))
        found = cursor.fetchall()
        rated = reviews.ratings(cursor, list(days))
    for movie in found:
        movie["rating"], movie["review_count"] = rated.get(movie["movie_id"], (None, 0))
        shows = days[movie["movie_id"]]
        movie["show_dates"] = [show["day"] for show in shows]
        movie["from_price"] = min(show["price"] for show in shows)
        on_sale = versions.get(movie["movie_id"], [])
        movie["languages"] = sorted({row["language"] for row in on_sale if row["language"]})
        movie["formats"] = [name for name in formats.FORMATS if any(row["format"] == name for row in on_sale)]
    return jsonify(found)


@blueprint.get("/movies/coming-soon")
def coming_soon():
    """Unreleased movies on an agency's list that are not on sale yet."""
    city_id = request.args.get("city_id", type=int)
    in_city, values = "", [clock.now().date(), clock.now()]
    if city_id:
        in_city = "AND am.agency_id IN (SELECT agency_id FROM theaters WHERE city_id = %s)"
        values.insert(1, city_id)
    with transaction() as cursor:
        cursor.execute(
            f"""SELECT * FROM movies m
                WHERE m.release_date > %s
                  AND EXISTS (SELECT 1 FROM agency_movies am JOIN agencies a ON am.agency_id = a.agency_id
                              WHERE am.movie_id = m.movie_id AND a.blocked_at IS NULL {in_city})
                  AND NOT EXISTS (SELECT 1 FROM screenings scr
                                  WHERE scr.movie_id = m.movie_id AND scr.start_time > %s)
                ORDER BY m.release_date, m.title""",
            values,
        )
        return jsonify(cursor.fetchall())


@blueprint.get("/movies/<int:movie_id>")
def movie_details(movie_id):
    city_id = request.args.get("city_id", type=int)
    with transaction() as cursor:
        cursor.execute("SELECT * FROM movies WHERE movie_id = %s", (movie_id,))
        movie = cursor.fetchone()
        if not movie:
            raise ApiError(404, "Movie not found")
        query = SHOWS.replace("s.capacity,", f"s.capacity, {SEATS_LEFT} AS seats_left,")
        query = query.replace("scr.price,", f"scr.price, {seats.CHEAPEST} AS from_price,", 1)
        query += f" WHERE scr.start_time > %s AND {ON_SALE} AND scr.movie_id = %s"
        values = [clock.now(), clock.now(), movie_id]
        if city_id:
            query += " AND t.city_id = %s"
            values.append(city_id)
        cursor.execute(query + " ORDER BY scr.start_time", values)
        movie["screenings"] = [with_seat_types(show) for show in cursor.fetchall()]
    return jsonify(movie)


@blueprint.get("/theaters")
def theaters():
    """Theaters with upcoming shows, and their movies, the soonest first."""
    city_id = request.args.get("city_id", type=int)
    condition, values = f"scr.start_time > %s AND {ON_SALE}", [clock.now()]
    if city_id:
        condition += " AND t.city_id = %s"
        values.append(city_id)
    with transaction() as cursor:
        cursor.execute(
            f"""SELECT t.theater_id, t.name, t.address, c.name AS city_name,
                       m.movie_id, m.title, m.genre, m.poster_url, MIN(scr.start_time) AS next_show
                FROM screenings scr
                JOIN screens s ON scr.screen_id = s.screen_id
                JOIN theaters t ON s.theater_id = t.theater_id
                JOIN cities c ON t.city_id = c.city_id
                JOIN movies m ON scr.movie_id = m.movie_id
                WHERE {condition}
                GROUP BY t.theater_id, t.name, t.address, c.name, m.movie_id, m.title, m.genre, m.poster_url
                ORDER BY c.name, t.name, t.theater_id, next_show, m.title""",
            values,
        )
        found = {}
        for row in cursor.fetchall():
            theater = found.setdefault(
                row["theater_id"],
                {name: row[name] for name in ("theater_id", "name", "address", "city_name")} | {"movies": []},
            )
            theater["movies"].append(
                {name: row[name] for name in ("movie_id", "title", "genre", "poster_url", "next_show")}
            )
    return jsonify(list(found.values()))


@blueprint.get("/screenings/<int:screening_id>")
def show_details(screening_id):
    with transaction() as cursor:
        cursor.execute(SHOWS + " WHERE scr.screening_id = %s", (screening_id,))
        show = cursor.fetchone()
        if not show:
            raise ApiError(404, "This show no longer exists.")
        cursor.execute("SELECT title, genre, poster_url FROM movies WHERE movie_id = %s", (show["movie_id"],))
        movie = cursor.fetchone()
    return jsonify({**with_seat_types(show), "movie_title": movie["title"], "genre": movie["genre"], "poster_url": movie["poster_url"]})
