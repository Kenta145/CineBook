import threading
from contextlib import contextmanager

from flask import current_app
from mysql.connector.pooling import MySQLConnectionPool

from .errors import ApiError

WAIT_SECONDS = 10


def connection_options(config):
    return {
        "host": config["MYSQL_HOST"],
        "port": config["MYSQL_PORT"],
        "user": config["MYSQL_USER"],
        "password": config["MYSQL_PASSWORD"],
        "database": config["MYSQL_DB"],
    }


class Database:
    """A connection pool that waits for a free connection instead of failing."""

    def __init__(self, config):
        self.size = config["MYSQL_POOL_SIZE"]
        self.options = connection_options(config)
        self.pool = None
        self.lock = threading.Lock()
        self.free = threading.BoundedSemaphore(self.size)

    def connect(self):
        # Opened on first use, so the app can start before the database does.
        with self.lock:
            if self.pool is None:
                self.pool = MySQLConnectionPool(pool_name="cinebook", pool_size=self.size, **self.options)
        return self.pool.get_connection()


def init_app(app):
    app.extensions["database"] = Database(app.config)


@contextmanager
def transaction():
    """Yield a cursor. Commits at the end, or undoes everything on an error."""
    database = current_app.extensions["database"]
    if not database.free.acquire(timeout=WAIT_SECONDS):
        raise ApiError(503, "The site is busy. Please try again in a moment.")
    try:
        connection = database.connect()
        try:
            cursor = connection.cursor(dictionary=True, buffered=True)
            yield cursor
            connection.commit()
        except BaseException:
            if connection.is_connected():
                connection.rollback()
            raise
        finally:
            connection.close()
    finally:
        database.free.release()
