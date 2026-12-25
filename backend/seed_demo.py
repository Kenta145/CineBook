"""Fill an empty development database with a week of shows to click through.

Does nothing if the demo agency already exists.
"""
import os
from datetime import datetime, time, timedelta

from werkzeug.security import generate_password_hash

from app import app
from cinebook import clock
from cinebook.db import transaction

PASSWORD = "demo-password"
MOVIES = [
    ("Midnight Express Line", "Thriller", 128, "A signalman notices a train that is not on any timetable."),
    ("Ocean of Stars", "Sci-Fi", 142, "The last crew to leave Earth finds a message addressed to them."),
    ("The Last Raga", "Drama", 117, "A retired sitar player agrees to one final student."),
    ("Neon Monsoon", "Action", 134, "One courier, one flooded city, one night to deliver."),
    ("Paper Tigers", "Comedy", 105, "Three clerks accidentally become the most feared gang in town."),
    ("Kolkata Nights", "Romance", 121, "Two strangers keep missing the same last tram."),
]
# name, address, city, seats on each screen
THEATERS = [
    ("Galaxy Bandra", "Hill Road, Bandra West", "Mumbai", (80, 45)),
    ("Galaxy Saket", "Press Enclave Marg, Saket", "Delhi", (100,)),
    ("Galaxy Park Street", "Park Street", "Kolkata", (60,)),
]
START_HOURS = (11, 15, 19)
DAYS = 7


def seed():
    if os.environ.get("CINEBOOK_ENV") == "production":
        raise SystemExit("Demo accounts have a public password, so they are not for production.")

    with app.app_context(), transaction() as cursor:

        def insert(query, *values):
            cursor.execute(query, values)
            return cursor.lastrowid

        cursor.execute("SELECT 1 FROM agencies WHERE email = 'agency@example.com'")
        if cursor.fetchone():
            print("Demo data is already there.")
            return

        password = generate_password_hash(PASSWORD)
        insert("INSERT INTO users (username, email, password) VALUES ('demo', 'user@example.com', %s)", password)
        agency_id = insert(
            "INSERT INTO agencies (name, email, password) VALUES ('Galaxy Cinemas', 'agency@example.com', %s)", password
        )
        movies = []
        for title, genre, minutes, description in MOVIES:
            movie_id = insert(
                "INSERT INTO movies (title, genre, duration_minutes, description) VALUES (%s, %s, %s, %s)",
                title, genre, minutes, description,
            )
            insert("INSERT INTO agency_movies (agency_id, movie_id) VALUES (%s, %s)", agency_id, movie_id)
            movies.append((movie_id, minutes))

        tomorrow = clock.now().date() + timedelta(days=1)
        turn = 0
        for name, address, city, screens in THEATERS:
            cursor.execute("SELECT city_id FROM cities WHERE name = %s", (city,))
            theater_id = insert(
                "INSERT INTO theaters (name, address, city_id, agency_id) VALUES (%s, %s, %s, %s)",
                name, address, cursor.fetchone()["city_id"], agency_id,
            )
            for number, capacity in enumerate(screens, 1):
                screen_id = insert(
                    "INSERT INTO screens (theater_id, screen_number, capacity) VALUES (%s, %s, %s)",
                    theater_id, number, capacity,
                )
                for day in range(DAYS):
                    for hour in START_HOURS:
                        movie_id, minutes = movies[turn % len(movies)]
                        turn += 1
                        start = datetime.combine(tomorrow + timedelta(days=day), time(hour))
                        insert(
                            """INSERT INTO screenings (movie_id, screen_id, start_time, end_time, price)
                               VALUES (%s, %s, %s, %s, %s)""",
                            movie_id, screen_id, start, start + timedelta(minutes=minutes), 200 + 50 * number,
                        )
    print(f"Demo data added. Log in as user@example.com or agency@example.com, password: {PASSWORD}")


if __name__ == "__main__":
    seed()
