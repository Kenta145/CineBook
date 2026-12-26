import pytest

from conftest import Account, make_past
from test_bookings import book


def rate(account, movie_id, rating=4, text="Lovely songs."):
    return account.put(f"/api/movies/{movie_id}/review", json={"rating": rating, "text": text})


def reviews(client, movie_id, page=1):
    return client.get(f"/api/movies/{movie_id}/reviews?page={page}").json


@pytest.fixture
def watched(user, venue, screening_id, db):
    """The movie `user` has seen."""
    book(user, screening_id, "A1")
    make_past(db, screening_id)
    return venue.movie_id


def test_someone_who_saw_the_movie_can_review_it(client, user, watched):
    assert reviews(user, watched)["can_review"] is True
    assert rate(user, watched).status_code == 200
    found = reviews(client, watched)
    assert (found["average"], found["total"], found["spread"]) == (4.0, 1, [0, 0, 0, 1, 0])
    [review] = found["found"]
    assert (review["name"], review["rating"], review["text"]) == ("asha", 4, "Lovely songs.")
    assert "email" not in review and "user_id" not in review
    assert (found["mine"], found["can_review"]) == (None, False)
    assert reviews(user, watched)["mine"]["rating"] == 4


def test_a_rating_needs_no_text(user, watched):
    assert rate(user, watched, 5, "").status_code == 200
    assert reviews(user, watched)["found"][0]["text"] is None


def test_a_second_review_replaces_the_first(user, watched):
    rate(user, watched, 2)
    rate(user, watched, 5, "Better the second time.")
    found = reviews(user, watched)
    assert (found["total"], found["average"], found["found"][0]["text"]) == (1, 5.0, "Better the second time.")


def test_own_review_can_be_deleted(user, watched):
    rate(user, watched)
    assert user.delete(f"/api/movies/{watched}/review").status_code == 200
    assert reviews(user, watched)["total"] == 0
    assert user.delete(f"/api/movies/{watched}/review").status_code == 404


def test_only_people_who_saw_it_can_review(app, client, agency, user, venue, screening_id):
    assert rate(client, venue.movie_id).status_code == 401
    assert rate(agency, venue.movie_id).status_code == 401
    assert rate(user, venue.movie_id).status_code == 403
    book(user, screening_id, "A1")  # but the show is still to come
    assert rate(user, venue.movie_id).status_code == 403
    assert reviews(user, venue.movie_id)["can_review"] is False


@pytest.mark.parametrize("rating,text", [(0, ""), (6, ""), ("x", ""), (None, ""), (4.5, ""), (4, "x" * 1001), (4, 7)])
def test_bad_reviews_are_rejected(user, watched, rating, text):
    assert rate(user, watched, rating, text).status_code == 400


def test_unknown_movie(client, user):
    assert client.get("/api/movies/99999/reviews").status_code == 404
    assert rate(user, 99999).status_code == 404


def test_reviews_come_in_pages_newest_first(client, venue, db):
    for number in range(12):
        db.execute("INSERT INTO users (username, email, password) VALUES (%s, %s, '')", (f"u{number}", f"{number}@x.in"))
        db.execute(
            "INSERT INTO reviews (user_id, movie_id, rating, created_at) VALUES (%s, %s, 3, '2026-01-01' + INTERVAL %s DAY)",
            (db.lastrowid, venue.movie_id, number),
        )
    first, second = reviews(client, venue.movie_id), reviews(client, venue.movie_id, 2)
    assert (first["total"], len(first["found"]), len(second["found"])) == (12, 10, 2)
    assert first["found"][0]["name"] == "u11"


def test_movie_lists_show_the_rating(client, user, venue, watched):
    venue.schedule()
    assert client.get("/api/movies").json[0]["rating"] is None
    rate(user, watched, 4)
    [movie] = client.get("/api/movies").json
    assert (movie["rating"], movie["review_count"]) == (4.0, 1)


def test_tickets_tell_what_you_gave_the_movie(user, watched):
    assert user.get("/api/user/bookings").json[0]["my_rating"] is None
    rate(user, watched, 3)
    assert user.get("/api/user/bookings").json[0]["my_rating"] == 3


def test_admin_sees_and_removes_reviews(admin, client, user, watched):
    rate(user, watched, 1, "Rude words")
    [review] = admin.get("/api/admin/reviews").json["found"]
    assert (review["name"], review["movie_title"], review["text"]) == ("asha", "Monsoon", "Rude words")
    assert user.delete(f"/api/admin/reviews/{review['review_id']}").status_code == 401
    assert admin.delete(f"/api/admin/reviews/{review['review_id']}").status_code == 200
    assert admin.delete(f"/api/admin/reviews/{review['review_id']}").status_code == 404
    assert reviews(client, watched)["total"] == 0


def test_reviews_of_blocked_users_are_hidden(admin, client, user, venue, watched):
    venue.schedule()
    rate(user, watched)
    user_id = admin.get("/api/admin/users").json["found"][0]["id"]
    admin.put(f"/api/admin/users/{user_id}", json={"blocked": True})
    assert (reviews(client, watched)["total"], reviews(client, watched)["average"]) == (0, None)
    assert client.get("/api/movies").json[0]["review_count"] == 0
    admin.put(f"/api/admin/users/{user_id}", json={"blocked": False})
    assert reviews(client, watched)["total"] == 1
