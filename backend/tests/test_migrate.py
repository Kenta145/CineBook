from pathlib import Path

import pytest

from conftest import TEST_DB, connect, load_schema

OLD_DB = TEST_DB + "_old"


@pytest.fixture
def old():
    """A database as the first version of the site left it, with data in it."""
    admin = connect()
    admin.cursor().execute(f"DROP DATABASE IF EXISTS {OLD_DB}")
    load_schema(Path(__file__).with_name("schema_v1.sql"), OLD_DB)
    connection = connect(database=OLD_DB)
    connection.autocommit = False
    cursor = connection.cursor(dictionary=True, buffered=True)
    for statement in (
        "INSERT INTO users (user_id, username, password, email) VALUES (1, 'a', 'x', 'a@x.io'), (2, 'b', 'x', 'b@x.io')",
        "INSERT INTO agencies (agency_id, name, email, password) VALUES (1, 'G', 'g@x.io', 'x')",
        "INSERT INTO theaters (theater_id, name, address, city_id, agency_id) VALUES (1, 'T', 'x', 1, 1)",
        "INSERT INTO screens (screen_id, theater_id, screen_number) VALUES (1, 1, 1)",
        "INSERT INTO movies (movie_id, title) VALUES (1, 'M')",
        """INSERT INTO screenings (screening_id, movie_id, screen_id, start_time, end_time, price)
           VALUES (1, 1, 1, '2030-01-01 10:00', '2030-01-01 12:00', 4)""",
        """INSERT INTO bookings (user_id, screening_id, seat_number, booking_time) VALUES
           (1, 1, 'A1', '2026-01-01 10:00'), (1, 1, 'A2', '2026-01-01 10:00'),
           (1, 1, 'B1', '2026-01-02 10:00'), (2, 1, 'C1', '2026-01-01 10:00')""",
    ):
        cursor.execute(statement)
    connection.commit()
    yield connection, cursor
    connection.close()
    admin.cursor().execute(f"DROP DATABASE IF EXISTS {OLD_DB}")
    admin.close()


def structure(cursor, database):
    cursor.execute(
        """SELECT table_name AS t, column_name AS c, column_type AS k, is_nullable AS n
           FROM information_schema.columns WHERE table_schema = %s ORDER BY 1, 2""",
        (database,),
    )
    return [tuple(row.values()) for row in cursor.fetchall()]


def test_upgrade_keeps_bookings_and_turns_dollars_into_rupees_once(old, db):
    from migrate import is_current, migrate

    connection, cursor = old
    assert not is_current(connection)
    migrate(connection)
    migrate(connection)
    assert is_current(connection)

    cursor.execute("SELECT version FROM schema_version")
    assert [row["version"] for row in cursor.fetchall()] == [2, 3, 4, 5, 6, 7, 8]
    cursor.execute("SELECT price FROM screenings")
    assert cursor.fetchone()["price"] == 332
    cursor.execute(
        """SELECT o.user_id, o.total, GROUP_CONCAT(b.seat_number ORDER BY b.seat_number) AS seats
           FROM orders o JOIN bookings b ON b.order_id = o.order_id
           GROUP BY o.order_id ORDER BY seats"""
    )
    assert [tuple(row.values()) for row in cursor.fetchall()] == [
        (1, 664, "A1,A2"), (1, 332, "B1"), (2, 332, "C1"),
    ]
    cursor.execute("SELECT category, price FROM bookings")
    assert {tuple(row.values()) for row in cursor.fetchall()} == {("regular", 332)}
    cursor.execute("SELECT row_categories, formats FROM screens")
    assert cursor.fetchone() == {"row_categories": "R" * 10, "formats": "2D"}
    assert structure(cursor, OLD_DB) == structure(db, TEST_DB)


def test_new_database_needs_no_upgrade(db):
    from migrate import is_current

    connection = connect(database=TEST_DB)
    assert is_current(connection)
    connection.close()


def test_empty_database_is_created_and_an_existing_one_is_kept(old, db):
    from migrate import prepare

    connection, cursor = old
    prepare(connection)
    cursor.execute("SELECT COUNT(*) AS n FROM orders")
    assert cursor.fetchone()["n"] == 3

    cursor.execute(f"DROP DATABASE {OLD_DB}")
    cursor.execute(f"CREATE DATABASE {OLD_DB}")
    cursor.execute(f"USE {OLD_DB}")
    prepare(connection)
    assert structure(cursor, OLD_DB) == structure(db, TEST_DB)
    cursor.execute("SELECT COUNT(*) AS n FROM cities")
    assert cursor.fetchone()["n"] == 10
