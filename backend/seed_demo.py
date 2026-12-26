"""Fill an empty development database with a week of shows to click through.

Does nothing if the demo agency already exists.
"""
import os
import secrets
from datetime import datetime, time, timedelta

from werkzeug.security import generate_password_hash

from app import app
from cinebook import clock, seats, tickets
from cinebook.db import transaction

PASSWORD = "demo-password"
MOVIES = [
    ("Midnight Express Line", "Thriller", "English", 128, "A signalman notices a train that is not on any timetable."),
    ("Ocean of Stars", "Sci-Fi", "English", 142, "The last crew to leave Earth finds a message addressed to them."),
    ("The Last Raga", "Drama", "Hindi", 117, "A retired sitar player agrees to one final student."),
    ("Neon Monsoon", "Action", "Hindi", 134, "One courier, one flooded city, one night to deliver."),
    ("Paper Tigers", "Comedy", "Tamil", 105, "Three clerks accidentally become the most feared gang in town."),
    ("Kolkata Nights", "Romance", "Bengali", 121, "Two strangers keep missing the same last tram."),
    ("Delhi Drift", "Action", "Hindi", 126, "A night-shift cab driver picks up the wrong passenger."),
    ("The Tiffin Heist", "Comedy", "Hindi", 109, "Four lunch carriers plan the politest robbery in Mumbai."),
    ("Salt and Stars", "Drama", "Tamil", 133, "A fisherman's daughter builds a telescope from scrap."),
    ("Madras Midnight", "Thriller", "Tamil", 124, "A radio host takes a call from a caller who died last year."),
    ("Eleven Minutes Late", "Comedy", "English", 101, "One delayed flight, one very small airport."),
    ("Rain on Rails", "Drama", "Bengali", 118, "Three generations share one last train journey north."),
]
# Released this many days from now
COMING_SOON = [
    ("Monsoon Mail", "Drama", "Malayalam", 126, "A postman sets out to deliver a letter forty years late.", 20),
    ("Second Innings", "Sports", "Hindi", 138, "A dropped captain returns to coach the team that dropped her.", 34),
    ("The Clockmaker of Pune", "Mystery", "Marathi", 119, "Every clock he repairs stops at the same minute.", 48),
    ("Signal Lost", "Sci-Fi", "English", 131, "A lunar relay station starts answering questions nobody asked.", 75),
]
# name, address, city, seats and formats of each screen
THEATERS = [
    ("Galaxy Bandra", "Hill Road, Bandra West", "Mumbai", ((80, "2D,3D"), (45, "2D"))),
    ("Galaxy Saket", "Press Enclave Marg, Saket", "Delhi", ((100, "2D,IMAX"),)),
    ("Galaxy Powai", "Central Avenue, Powai", "Mumbai", ((70, "2D,3D"),)),
    ("Galaxy Park Street", "Park Street", "Kolkata", ((60, "2D"),)),
]
# username, position in MOVIES, stars, text
REVIEWS = [
    ("demo_asha", 4, 5, "I laughed until the interval and then some. The clerks are perfect."),
    ("demo_ravi", 4, 4, "Very funny first half, slower second half."),
    ("demo_meera", 4, 4, None),
    ("demo_asha", 0, 4, "Tense from the first minute. Sit near the back."),
    ("demo_kabir", 0, 3, "Good idea, but the ending is rushed."),
    ("demo_ravi", 1, 5, "See it in IMAX if you can."),
    ("demo_meera", 2, 5, "The last concert scene alone is worth the ticket."),
    ("demo_kabir", 7, 4, "A very polite robbery indeed."),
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
        user_id = insert("INSERT INTO users (username, email, password) VALUES ('demo', 'user@example.com', %s)", password)
        insert("INSERT INTO admins (email, password) VALUES ('admin@example.com', %s)", password)
        insert(
            "INSERT INTO discounts (code, percent, max_uses, created_at) VALUES ('WELCOME10', 10, 500, %s)", clock.now()
        )
        agency_id = insert(
            "INSERT INTO agencies (name, email, password) VALUES ('Galaxy Cinemas', 'agency@example.com', %s)", password
        )
        movies = []
        for title, genre, language, minutes, description in MOVIES:
            movie_id = insert(
                "INSERT INTO movies (title, genre, language, duration_minutes, description) VALUES (%s, %s, %s, %s, %s)",
                title, genre, language, minutes, description,
            )
            insert("INSERT INTO agency_movies (agency_id, movie_id) VALUES (%s, %s)", agency_id, movie_id)
            movies.append((movie_id, minutes, language))

        for title, genre, language, minutes, description, days in COMING_SOON:
            movie_id = insert(
                """INSERT INTO movies (title, genre, language, duration_minutes, description, release_date)
                   VALUES (%s, %s, %s, %s, %s, %s)""",
                title, genre, language, minutes, description, clock.now().date() + timedelta(days=days),
            )
            insert("INSERT INTO agency_movies (agency_id, movie_id) VALUES (%s, %s)", agency_id, movie_id)

        tomorrow = clock.now().date() + timedelta(days=1)
        # Someone nobody can log in as, whose bookings give the sales page something to show.
        guest_id = insert(
            "INSERT INTO users (username, email, password) VALUES ('guest', 'guest@example.com', %s)",
            generate_password_hash(secrets.token_hex(16)),
        )
        turn = 0
        for name, address, city, screens in THEATERS:
            cursor.execute("SELECT city_id FROM cities WHERE name = %s", (city,))
            theater_id = insert(
                "INSERT INTO theaters (name, address, city_id, agency_id) VALUES (%s, %s, %s, %s)",
                name, address, cursor.fetchone()["city_id"], agency_id,
            )
            for number, (capacity, offered) in enumerate(screens, 1):
                # The last row has recliners, and the two in front of it are premium.
                rows = "R" * (seats.row_count(capacity) - 3) + "PPL"
                screen_id = insert(
                    """INSERT INTO screens (theater_id, screen_number, capacity, row_categories, formats)
                       VALUES (%s, %s, %s, %s, %s)""",
                    theater_id, number, capacity, rows, offered,
                )
                for day in range(DAYS):
                    for hour in START_HOURS:
                        movie_id, minutes, original = movies[turn % len(movies)]
                        turn += 1
                        start = datetime.combine(tomorrow + timedelta(days=day), time(hour))
                        # One later show a day uses the better format, and English movies are also shown dubbed.
                        show_format = offered.split(",")[-1] if hour == START_HOURS[1 + day % 2] else "2D"
                        language = "Hindi" if original == "English" and turn // len(movies) % 2 else original
                        price = (200 if show_format == "2D" else 280) + 50 * number
                        screening_id = insert(
                            """INSERT INTO screenings (movie_id, screen_id, start_time, end_time, price,
                                                       premium_price, recliner_price, format, language)
                               VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)""",
                            movie_id, screen_id, start, start + timedelta(minutes=minutes), price,
                            price + 100, price + 250, show_format, language,
                        )
                        count = turn * 7 % 5  # from none to four seats, in the middle of the hall
                        if count:
                            show = {"capacity": capacity, "row_categories": rows, "price": price}
                            show |= {"premium_price": price + 100, "recliner_price": price + 250}
                            first = (seats.row_count(capacity) - 1 - turn % 3) * 10 + 3 - capacity % 10 // 2
                            chosen = list(seats.priced(show).values())[first : first + count]
                            total = sum(detail["price"] for detail in chosen)
                            booking = tickets.create(cursor, guest_id, screening_id, chosen, total)
                            cursor.execute(
                                "UPDATE orders SET created_at = %s WHERE reference = %s",
                                (clock.now() - timedelta(days=turn * 5 % 21), booking["reference"]),
                            )

        # The demo customer saw one movie two days ago, so there is something to review.
        movie_id, minutes, language = movies[4]
        cursor.execute("SELECT MIN(screen_id) AS screen_id FROM screens")
        start = datetime.combine(clock.now().date() - timedelta(days=2), time(START_HOURS[-1]))
        screening_id = insert(
            """INSERT INTO screenings (movie_id, screen_id, start_time, end_time, price, premium_price,
                                       recliner_price, language)
               VALUES (%s, %s, %s, %s, 250, 350, 500, %s)""",
            movie_id, cursor.fetchone()["screen_id"], start, start + timedelta(minutes=minutes), language,
        )
        seen = [{"seat": seat, "category": "regular", "price": 250} for seat in ("C5", "C6")]
        booking = tickets.create(cursor, user_id, screening_id, seen, 500)
        cursor.execute(
            "UPDATE orders SET created_at = %s WHERE reference = %s", (start - timedelta(days=1), booking["reference"])
        )
        for number, (reviewer, movie, stars, words) in enumerate(REVIEWS):
            cursor.execute("SELECT user_id FROM users WHERE username = %s", (reviewer,))
            found = cursor.fetchone()
            reviewer_id = found["user_id"] if found else insert(
                "INSERT INTO users (username, email, password) VALUES (%s, %s, %s)",
                reviewer, f"{reviewer}@example.com", generate_password_hash(secrets.token_hex(16)),
            )
            insert(
                "INSERT INTO reviews (user_id, movie_id, rating, text, created_at) VALUES (%s, %s, %s, %s, %s)",
                reviewer_id, movies[movie][0], stars, words, clock.now() - timedelta(days=number + 1, hours=number * 5),
            )
    print(f"Demo data added. Log in as user@example.com, agency@example.com or (at /admin) admin@example.com, password: {PASSWORD}")


if __name__ == "__main__":
    seed()
