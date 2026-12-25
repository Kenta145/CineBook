import logging
import os
import secrets
from pathlib import Path

PUBLISHED_KEY = "your_secret_key"  # was the default in this public repository


def is_production():
    return os.environ.get("CINEBOOK_ENV") == "production"


def load():
    env = os.environ
    production = is_production()
    secret_key = env.get("SECRET_KEY")
    if secret_key == PUBLISHED_KEY:
        secret_key = None

    if production:
        if not secret_key:
            raise RuntimeError("Set SECRET_KEY to a long random value of your own.")
        if not env.get("MYSQL_PASSWORD"):
            raise RuntimeError("Set MYSQL_PASSWORD.")
        if env.get("PAYMENTS") != "simulated":
            raise RuntimeError(
                "Only simulated payments are available, so customers get tickets without paying. "
                "Set PAYMENTS=simulated to confirm that this is what you want."
            )
    elif not secret_key:
        logging.getLogger(__name__).warning(
            "SECRET_KEY is not set, so everyone is logged out whenever the server restarts."
        )
        secret_key = secrets.token_hex(32)

    return {
        "SITE_FOLDER": Path(__file__).resolve().parents[2] / "frontend" / "dist",
        "SECRET_KEY": secret_key,
        "SESSION_COOKIE_HTTPONLY": True,
        "SESSION_COOKIE_SAMESITE": "Lax",
        "SESSION_COOKIE_SECURE": production,
        "MAX_CONTENT_LENGTH": 64 * 1024,
        "LOGIN_ATTEMPTS_PER_MINUTE": 10,
        "MYSQL_HOST": env.get("MYSQL_HOST", "localhost"),
        "MYSQL_PORT": int(env.get("MYSQL_PORT", 3306)),
        "MYSQL_USER": env.get("MYSQL_USER", "root"),
        "MYSQL_PASSWORD": env.get("MYSQL_PASSWORD", "root"),
        "MYSQL_DB": env.get("MYSQL_DB", "cinema1"),
        "MYSQL_POOL_SIZE": int(env.get("MYSQL_POOL_SIZE", 10)),
    }
