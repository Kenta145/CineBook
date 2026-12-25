"""Add an admin, or give one a new password.

    python backend/create_admin.py you@example.com

Admins see all accounts and sales, so this is the only way to make one.
"""
import getpass
import sys

from app import app
from cinebook.auth import new_password
from cinebook.db import transaction
from cinebook.errors import ApiError
from cinebook.validation import email


def save(address, password):
    values = (email({"email": address}), new_password({"password": password}))
    with transaction() as cursor:
        cursor.execute(
            "INSERT INTO admins (email, password) VALUES (%s, %s) ON DUPLICATE KEY UPDATE password = VALUES(password)",
            values,
        )


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    chosen = getpass.getpass("New password: ")
    if chosen != getpass.getpass("The same again: "):
        raise SystemExit("The passwords are different. Nothing was changed.")
    try:
        with app.app_context():
            save(sys.argv[1], chosen)
    except ApiError as problem:
        raise SystemExit(problem.message) from None
    print("Saved. Log in at /admin on the site.")
