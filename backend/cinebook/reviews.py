"""Star ratings and reviews, by customers who have seen the movie."""
from flask import Blueprint, jsonify, session

from . import clock
from .auth import logged_in, login_required
from .db import transaction
from .errors import ApiError
from .validation import integer, json_body, page_number, text

blueprint = Blueprint("reviews", __name__)

PAGE_SIZE = 10
ADMIN_PAGE_SIZE = 25
# Reviews r that people can see. Those of blocked users come back when they do.
VISIBLE = "r.user_id NOT IN (SELECT user_id FROM users WHERE blocked_at IS NOT NULL)"


def ratings(cursor, movie_ids):
    """The average rating and number of reviews of each movie that has any."""
    if not movie_ids:
        return {}
    placeholders = ", ".join(["%s"] * len(movie_ids))
    cursor.execute(
        f"""SELECT r.movie_id, AVG(r.rating) AS average, COUNT(*) AS total
            FROM reviews r WHERE r.movie_id IN ({placeholders}) AND {VISIBLE} GROUP BY r.movie_id""",
        tuple(movie_ids),
    )
    return {row["movie_id"]: (round(float(row["average"]), 1), row["total"]) for row in cursor.fetchall()}


def require_movie(cursor, movie_id):
    cursor.execute("SELECT 1 FROM movies WHERE movie_id = %s", (movie_id,))
    if not cursor.fetchone():
        raise ApiError(404, "Movie not found")


def has_seen(cursor, movie_id):
    """Whether this customer had a ticket for a show of the movie that has ended."""
    cursor.execute(
        """SELECT 1 FROM orders o JOIN screenings scr ON o.screening_id = scr.screening_id
           WHERE o.user_id = %s AND scr.movie_id = %s AND scr.end_time <= %s LIMIT 1""",
        (session["user_id"], movie_id, clock.now()),
    )
    return cursor.fetchone() is not None


@blueprint.get("/movies/<int:movie_id>/reviews")
def movie_reviews(movie_id):
    page = page_number()
    is_user = logged_in("user") is not None
    with transaction() as cursor:
        require_movie(cursor, movie_id)
        average, total = ratings(cursor, [movie_id]).get(movie_id, (None, 0))
        cursor.execute(
            f"SELECT r.rating, COUNT(*) AS total FROM reviews r WHERE r.movie_id = %s AND {VISIBLE} GROUP BY r.rating",
            (movie_id,),
        )
        counts = {row["rating"]: row["total"] for row in cursor.fetchall()}
        cursor.execute(
            f"""SELECT r.review_id, r.rating, r.text, r.created_at, u.username AS name
                FROM reviews r JOIN users u ON r.user_id = u.user_id
                WHERE r.movie_id = %s AND {VISIBLE}
                ORDER BY r.created_at DESC, r.review_id DESC LIMIT %s OFFSET %s""",
            (movie_id, PAGE_SIZE, (page - 1) * PAGE_SIZE),
        )
        found = cursor.fetchall()
        mine, can_review = None, False
        if is_user:
            cursor.execute(
                "SELECT review_id, rating, text, created_at FROM reviews WHERE movie_id = %s AND user_id = %s",
                (movie_id, session["user_id"]),
            )
            mine = cursor.fetchone()
            can_review = has_seen(cursor, movie_id)
    return jsonify(
        average=average,
        total=total,
        spread=[counts.get(stars, 0) for stars in range(1, 6)],
        page_size=PAGE_SIZE,
        found=found,
        mine=mine,
        can_review=can_review,
    )


@blueprint.put("/movies/<int:movie_id>/review")
@login_required("user")
def save_review(movie_id):
    data = json_body()
    rating = integer(data, "rating", "Rating", high=5)
    words = text(data, "text", "Review", max_length=1000, required=False)
    with transaction() as cursor:
        require_movie(cursor, movie_id)
        if not has_seen(cursor, movie_id):
            raise ApiError(403, "You can review a movie once you have seen it with a CineBook ticket.")
        cursor.execute(
            """INSERT INTO reviews (user_id, movie_id, rating, text, created_at) VALUES (%s, %s, %s, %s, %s)
               ON DUPLICATE KEY UPDATE rating = VALUES(rating), text = VALUES(text), created_at = VALUES(created_at)""",
            (session["user_id"], movie_id, rating, words, clock.now()),
        )
    return jsonify(message="Review saved.")


def delete(condition, *values):
    with transaction() as cursor:
        cursor.execute(f"DELETE FROM reviews WHERE {condition}", values)
        if not cursor.rowcount:
            raise ApiError(404, "Review not found")
    return jsonify(message="Review deleted.")


@blueprint.delete("/movies/<int:movie_id>/review")
@login_required("user")
def delete_review(movie_id):
    return delete("movie_id = %s AND user_id = %s", movie_id, session["user_id"])


@blueprint.get("/admin/reviews")
@login_required("admin")
def latest_reviews():
    page = page_number()
    with transaction() as cursor:
        cursor.execute(f"SELECT COUNT(*) AS total FROM reviews r WHERE {VISIBLE}")
        total = cursor.fetchone()["total"]
        cursor.execute(
            f"""SELECT r.review_id, r.rating, r.text, r.created_at, u.username AS name, m.movie_id, m.title AS movie_title
                FROM reviews r JOIN users u ON r.user_id = u.user_id JOIN movies m ON r.movie_id = m.movie_id
                WHERE {VISIBLE} ORDER BY r.created_at DESC, r.review_id DESC LIMIT %s OFFSET %s""",
            (ADMIN_PAGE_SIZE, (page - 1) * ADMIN_PAGE_SIZE),
        )
        return jsonify(total=total, page_size=ADMIN_PAGE_SIZE, found=cursor.fetchall())


@blueprint.delete("/admin/reviews/<int:review_id>")
@login_required("admin")
def remove_review(review_id):
    return delete("review_id = %s", review_id)
