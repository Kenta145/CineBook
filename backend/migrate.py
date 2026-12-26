"""Bring an existing CineBook database up to date without losing data.

    python backend/migrate.py

Safe to run more than once. Back up the database first. If the database is
empty, this creates the tables.
"""
from pathlib import Path

from cinebook import config
from cinebook.db import connection_options
from cinebook.tickets import new_reference

import mysql.connector

LATEST = 8
OLD_RUPEES_PER_DOLLAR = 83  # the rate the site used while prices were stored in dollars


def exists(cursor, table, column=None):
    query = "SELECT 1 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = %s"
    values = [table]
    if column:
        query += " AND column_name = %s"
        values.append(column)
    cursor.execute(query + " LIMIT 1", values)
    return cursor.fetchone() is not None


def current_version(connection):
    cursor = connection.cursor(buffered=True)
    if not exists(cursor, "schema_version"):
        return 1
    cursor.execute("SELECT MAX(version) FROM schema_version")
    return cursor.fetchone()[0] or 1


def is_current(connection):
    return current_version(connection) >= LATEST


def migrate(connection):
    if current_version(connection) < 2:
        add_orders_and_rupees(connection)
    if current_version(connection) < 3:
        add_payments(connection)
    if current_version(connection) < 4:
        add_movie_details(connection)
    if current_version(connection) < 5:
        add_seat_types(connection)
    if current_version(connection) < 6:
        add_formats(connection)
    if current_version(connection) < 7:
        add_admins(connection)
    if current_version(connection) < 8:
        add_reviews(connection)


def prepare(connection):
    """Create the tables in an empty database, or upgrade an existing one."""
    cursor = connection.cursor(buffered=True)
    if exists(cursor, "users"):
        migrate(connection)
        return
    script = (Path(__file__).parent / "init_db.sql").read_text()
    lines = [line.split("--")[0] for line in script.splitlines()]
    for statement in "\n".join(lines).split(";"):
        # The database itself already exists, under a name of the owner's choice.
        if statement.strip() and not statement.strip().startswith(("CREATE DATABASE", "USE ")):
            cursor.execute(statement)
    connection.commit()


def add_orders_and_rupees(connection):
    cursor = connection.cursor(dictionary=True, buffered=True)
    # MySQL cannot undo table changes, so each of these can be repeated if the
    # upgrade is interrupted.
    cursor.execute(
        """CREATE TABLE IF NOT EXISTS orders (
            order_id INT AUTO_INCREMENT PRIMARY KEY,
            reference CHAR(13) NOT NULL UNIQUE,
            user_id INT NOT NULL,
            screening_id INT NOT NULL,
            total DECIMAL(12, 2) NOT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            checked_in_at DATETIME NULL,
            FOREIGN KEY (user_id) REFERENCES users(user_id),
            FOREIGN KEY (screening_id) REFERENCES screenings(screening_id) ON DELETE CASCADE
        )"""
    )
    cursor.execute(
        """CREATE TABLE IF NOT EXISTS seat_holds (
            screening_id INT NOT NULL,
            seat_number VARCHAR(10) NOT NULL,
            user_id INT NOT NULL,
            expires_at DATETIME NOT NULL,
            PRIMARY KEY (screening_id, seat_number),
            FOREIGN KEY (user_id) REFERENCES users(user_id),
            FOREIGN KEY (screening_id) REFERENCES screenings(screening_id) ON DELETE CASCADE
        )"""
    )
    if not exists(cursor, "bookings", "order_id"):
        cursor.execute(
            """ALTER TABLE bookings ADD COLUMN order_id INT NULL,
               ADD FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE CASCADE"""
        )
    if not exists(cursor, "schema_version"):
        cursor.execute("CREATE TABLE schema_version (version INT NOT NULL)")

    # Data changes and the version go in together, so prices are converted exactly once.
    connection.commit()
    connection.start_transaction()
    try:
        cursor.execute("UPDATE screenings SET price = price * %s", (OLD_RUPEES_PER_DOLLAR,))
        # Seats booked by one person for one show at the same moment were one booking.
        cursor.execute(
            """SELECT b.user_id, b.screening_id, b.booking_time, COUNT(*) * MAX(scr.price) AS total
               FROM bookings b JOIN screenings scr ON b.screening_id = scr.screening_id
               WHERE b.order_id IS NULL
               GROUP BY b.user_id, b.screening_id, b.booking_time"""
        )
        for old in cursor.fetchall():
            key = (old["user_id"], old["screening_id"], old["booking_time"])
            cursor.execute(
                """INSERT INTO orders (reference, user_id, screening_id, created_at, total)
                   VALUES (%s, %s, %s, COALESCE(%s, NOW()), %s)""",
                (new_reference(), *key, old["total"]),
            )
            cursor.execute(
                """UPDATE bookings SET order_id = %s
                   WHERE user_id = %s AND screening_id = %s AND booking_time <=> %s AND order_id IS NULL""",
                (cursor.lastrowid, *key),
            )
        cursor.execute("INSERT INTO schema_version (version) VALUES (2)")
        connection.commit()
    except BaseException:
        connection.rollback()
        raise
    cursor.execute("ALTER TABLE bookings MODIFY order_id INT NOT NULL")


def add_payments(connection):
    cursor = connection.cursor(dictionary=True, buffered=True)
    cursor.execute(
        """CREATE TABLE IF NOT EXISTS payments (
            payment_id INT AUTO_INCREMENT PRIMARY KEY,
            reference CHAR(13) NOT NULL UNIQUE,
            user_id INT NOT NULL,
            screening_id INT NULL,
            order_id INT NULL,
            status VARCHAR(20) NOT NULL DEFAULT 'pending',
            amount DECIMAL(12, 2) NOT NULL,
            seats VARCHAR(1000) NOT NULL,
            movie_title VARCHAR(255) NOT NULL,
            theater_name VARCHAR(255) NOT NULL,
            start_time DATETIME NOT NULL,
            created_at DATETIME NOT NULL,
            refunded_at DATETIME NULL,
            refund_reason VARCHAR(20) NULL,
            FOREIGN KEY (user_id) REFERENCES users(user_id),
            FOREIGN KEY (screening_id) REFERENCES screenings(screening_id) ON DELETE SET NULL,
            FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE SET NULL
        )"""
    )
    connection.commit()
    connection.start_transaction()
    try:
        # Existing bookings count as paid, so cancelling one shows up like any other.
        cursor.execute(
            """SELECT o.order_id, o.user_id, o.screening_id, o.total, o.created_at, m.title, t.name, scr.start_time,
                      GROUP_CONCAT(b.seat_number ORDER BY b.booking_id) AS seats
               FROM orders o
               JOIN bookings b ON b.order_id = o.order_id
               JOIN screenings scr ON o.screening_id = scr.screening_id
               JOIN movies m ON scr.movie_id = m.movie_id
               JOIN screens s ON scr.screen_id = s.screen_id
               JOIN theaters t ON s.theater_id = t.theater_id
               GROUP BY o.order_id, o.user_id, o.screening_id, o.total, o.created_at, m.title, t.name, scr.start_time"""
        )
        for order in cursor.fetchall():
            cursor.execute(
                """INSERT INTO payments (reference, status, order_id, user_id, screening_id, amount, created_at,
                                         movie_title, theater_name, start_time, seats)
                   VALUES (%s, 'paid', %s, %s, %s, %s, %s, %s, %s, %s, %s)""",
                (new_reference("PY"), *order.values()),
            )
        cursor.execute("INSERT INTO schema_version (version) VALUES (3)")
        connection.commit()
    except BaseException:
        connection.rollback()
        raise


def add_movie_details(connection):
    cursor = connection.cursor(buffered=True)
    if not exists(cursor, "movies", "language"):
        cursor.execute("ALTER TABLE movies ADD COLUMN language VARCHAR(50), ADD COLUMN banner_url VARCHAR(255)")
    cursor.execute("INSERT INTO schema_version (version) VALUES (4)")
    connection.commit()


def add_seat_types(connection):
    cursor = connection.cursor(buffered=True)
    if not exists(cursor, "screens", "row_categories"):
        cursor.execute("ALTER TABLE screens ADD COLUMN row_categories VARCHAR(100) NOT NULL")
    if not exists(cursor, "screenings", "premium_price"):
        cursor.execute(
            """ALTER TABLE screenings ADD COLUMN premium_price DECIMAL(10, 2) NULL,
               ADD COLUMN recliner_price DECIMAL(10, 2) NULL"""
        )
    if not exists(cursor, "bookings", "category"):
        cursor.execute(
            """ALTER TABLE bookings ADD COLUMN category VARCHAR(10) NOT NULL DEFAULT 'regular',
               ADD COLUMN price DECIMAL(10, 2) NOT NULL DEFAULT 0"""
        )
    if not exists(cursor, "payments", "seat_details"):
        cursor.execute("ALTER TABLE payments ADD COLUMN seat_details TEXT NULL")

    connection.commit()
    connection.start_transaction()
    try:
        # Everything so far was one type of seat, so its price is an equal share.
        cursor.execute("UPDATE screens SET row_categories = REPEAT('R', LEAST(CEIL(COALESCE(capacity, 100) / 10), 100))")
        cursor.execute(
            """UPDATE bookings b
               JOIN orders o ON b.order_id = o.order_id
               JOIN (SELECT order_id, COUNT(*) AS seats FROM bookings GROUP BY order_id) AS counted
                 ON counted.order_id = b.order_id
               SET b.price = ROUND(o.total / counted.seats, 2)"""
        )
        cursor.execute("INSERT INTO schema_version (version) VALUES (5)")
        connection.commit()
    except BaseException:
        connection.rollback()
        raise


def add_formats(connection):
    cursor = connection.cursor(buffered=True)
    if not exists(cursor, "screens", "formats"):
        cursor.execute("ALTER TABLE screens ADD COLUMN formats VARCHAR(50) NOT NULL DEFAULT '2D'")
    if not exists(cursor, "screenings", "format"):
        cursor.execute(
            """ALTER TABLE screenings ADD COLUMN format VARCHAR(10) NOT NULL DEFAULT '2D',
               ADD COLUMN language VARCHAR(50) NULL"""
        )
    if not exists(cursor, "orders", "rescheduled_from"):
        cursor.execute("ALTER TABLE orders ADD COLUMN rescheduled_from DATETIME NULL")
    connection.commit()
    connection.start_transaction()
    try:
        cursor.execute("UPDATE screenings scr JOIN movies m ON scr.movie_id = m.movie_id SET scr.language = m.language")
        cursor.execute("INSERT INTO schema_version (version) VALUES (6)")
        connection.commit()
    except BaseException:
        connection.rollback()
        raise


def add_admins(connection):
    cursor = connection.cursor(buffered=True)
    cursor.execute(
        """CREATE TABLE IF NOT EXISTS admins (
            admin_id INT AUTO_INCREMENT PRIMARY KEY,
            email VARCHAR(255) NOT NULL UNIQUE,
            password VARCHAR(255) NOT NULL
        )"""
    )
    cursor.execute(
        """CREATE TABLE IF NOT EXISTS discounts (
            discount_id INT AUTO_INCREMENT PRIMARY KEY,
            code VARCHAR(20) NOT NULL UNIQUE,
            percent INT NULL,
            amount DECIMAL(10, 2) NULL,
            starts_on DATE NULL,
            ends_on DATE NULL,
            max_uses INT NULL,
            active BOOLEAN NOT NULL DEFAULT TRUE,
            created_at DATETIME NOT NULL
        )"""
    )
    for table in ("users", "agencies"):
        if not exists(cursor, table, "blocked_at"):
            cursor.execute(f"ALTER TABLE {table} ADD COLUMN blocked_at DATETIME NULL")
    if not exists(cursor, "orders", "discount"):
        cursor.execute("ALTER TABLE orders ADD COLUMN discount DECIMAL(12, 2) NOT NULL DEFAULT 0")
    if not exists(cursor, "payments", "discount_id"):
        cursor.execute(
            """ALTER TABLE payments ADD COLUMN discount_id INT NULL,
               ADD COLUMN discount_code VARCHAR(20) NULL,
               ADD COLUMN discount DECIMAL(12, 2) NOT NULL DEFAULT 0,
               ADD FOREIGN KEY (discount_id) REFERENCES discounts(discount_id)"""
        )
    cursor.execute("INSERT INTO schema_version (version) VALUES (7)")
    connection.commit()


def add_reviews(connection):
    cursor = connection.cursor(buffered=True)
    cursor.execute(
        """CREATE TABLE IF NOT EXISTS reviews (
            review_id INT AUTO_INCREMENT PRIMARY KEY,
            user_id INT NOT NULL,
            movie_id INT NOT NULL,
            rating TINYINT NOT NULL,
            text VARCHAR(1000) NULL,
            created_at DATETIME NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
            FOREIGN KEY (movie_id) REFERENCES movies(movie_id) ON DELETE CASCADE,
            UNIQUE (movie_id, user_id)
        )"""
    )
    cursor.execute("INSERT INTO schema_version (version) VALUES (8)")
    connection.commit()


def connect():
    return mysql.connector.connect(**connection_options(config.load()))


if __name__ == "__main__":
    database = connect()
    prepare(database)
    print("The database is up to date.")
