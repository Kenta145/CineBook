"""Where customers and agencies change their own name, email and password."""
from flask import Blueprint, jsonify, session
from mysql.connector import errorcode
from mysql.connector.errors import IntegrityError
from werkzeug.security import check_password_hash

from .auth import account_name, limit_attempts, login_required, new_password, remember
from .db import transaction
from .errors import ApiError
from .validation import email, json_body

blueprint = Blueprint("profile", __name__)

# kind: table, its key, its name column
TABLES = {"user": ("users", "user_id", "username"), "agency": ("agencies", "agency_id", "name")}


def change(kind, data, columns, values):
    """Save new values, for someone who knows the current password."""
    table, key, _ = TABLES[kind]
    current = data.get("current_password")
    try:
        with transaction() as cursor:
            cursor.execute(f"SELECT password FROM {table} WHERE {key} = %s FOR UPDATE", (session[key],))
            if not isinstance(current, str) or not check_password_hash(cursor.fetchone()["password"], current):
                raise ApiError(403, "The current password is wrong.")
            assignments = ", ".join(f"{column} = %s" for column in columns)
            cursor.execute(f"UPDATE {table} SET {assignments} WHERE {key} = %s", (*values, session[key]))
    except IntegrityError as error:
        if error.errno == errorcode.ER_DUP_ENTRY:
            raise ApiError(409, "Another account already uses this name or email.") from None
        raise


def add_routes(kind):
    table, key, name_column = TABLES[kind]

    @login_required(kind)
    def show():
        with transaction() as cursor:
            cursor.execute(f"SELECT {name_column} AS name, email FROM {table} WHERE {key} = %s", (session[key],))
            return jsonify(cursor.fetchone())

    @login_required(kind)
    @limit_attempts
    def save_details():
        data = json_body()
        change(kind, data, (name_column, "email"), (account_name(data, "name", "Name"), email(data)))
        return jsonify(message="Profile saved.")

    @login_required(kind)
    @limit_attempts
    def save_password():
        data = json_body()
        password = new_password(data)
        change(kind, data, ("password",), (password,))
        # This device stays logged in. The others still have the old password's mark.
        remember(password)
        return jsonify(message="Password changed.")

    blueprint.add_url_rule(f"/{kind}/profile", f"{kind}_profile", show, methods=["GET"])
    blueprint.add_url_rule(f"/{kind}/profile", f"{kind}_save_profile", save_details, methods=["PUT"])
    blueprint.add_url_rule(f"/{kind}/password", f"{kind}_password", save_password, methods=["PUT"])


for account_kind in TABLES:
    add_routes(account_kind)
