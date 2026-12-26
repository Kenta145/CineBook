import hashlib
import threading
import time
from collections import defaultdict, deque
from functools import wraps

from flask import Blueprint, current_app, jsonify, request, session
from mysql.connector import errorcode
from mysql.connector.errors import IntegrityError
from werkzeug.security import check_password_hash, generate_password_hash

from .db import transaction
from .errors import ApiError
from .validation import email, json_body, text

blueprint = Blueprint("auth", __name__)

MIN_PASSWORD, MAX_PASSWORD = 8, 256


class AttemptLimiter:
    """Counts attempts per address over the last minute, in this process only."""

    def __init__(self):
        self.lock = threading.Lock()
        self.attempts = defaultdict(deque)

    def check(self, key, limit):
        now = time.monotonic()
        with self.lock:
            for other in [k for k, times in self.attempts.items() if times[-1] < now - 60]:
                del self.attempts[other]
            recent = self.attempts[key]
            while recent and recent[0] < now - 60:
                recent.popleft()
            if len(recent) >= limit:
                raise ApiError(429, "Too many attempts. Please wait a minute and try again.")
            recent.append(now)


def limit_attempts(view):
    limiter = AttemptLimiter()

    @wraps(view)
    def limited(*args, **kwargs):
        limiter.check(request.remote_addr, current_app.config["LOGIN_ATTEMPTS_PER_MINUTE"])
        return view(*args, **kwargs)

    return limited


# For each kind of account: how to say it, and a query for one that may use the site.
ACCOUNTS = {
    "user": ("a user", "SELECT user_id AS id, username AS name, password FROM users WHERE user_id = %s AND blocked_at IS NULL"),
    "agency": (
        "an agency", "SELECT agency_id AS id, name, password FROM agencies WHERE agency_id = %s AND blocked_at IS NULL"
    ),
    "admin": ("an admin", "SELECT admin_id AS id, email AS name, password FROM admins WHERE admin_id = %s"),
}


def password_mark(stored):
    """Changes with the password, so a login can tell that it is from before a change."""
    return hashlib.sha256(stored.encode()).hexdigest()[:16]


def remember(stored):
    session["password_mark"] = password_mark(stored)


def logged_in(kind):
    """The account of this kind that is logged in.

    Asked every time, so that blocking someone or changing a password works at once."""
    if f"{kind}_id" not in session:
        return None
    with transaction() as cursor:
        cursor.execute(ACCOUNTS[kind][1], (session[f"{kind}_id"],))
        account = cursor.fetchone()
    if not account or password_mark(account.pop("password")) != session.get("password_mark"):
        return None
    return account


def login_required(kind):
    def decorate(view):
        @wraps(view)
        def guarded(*args, **kwargs):
            if not logged_in(kind):
                raise ApiError(401, f"Please log in as {ACCOUNTS[kind][0]}.")
            return view(*args, **kwargs)

        return guarded

    return decorate


def new_password(data):
    password = data.get("password")
    if not isinstance(password, str) or not MIN_PASSWORD <= len(password) <= MAX_PASSWORD:
        raise ApiError(400, f"Password must be at least {MIN_PASSWORD} characters (and at most {MAX_PASSWORD}).")
    return generate_password_hash(password)


def account_name(data, field, label):
    name = text(data, field, label)
    # Login accepts a name or an email, so a name must not pass for someone's email.
    if "@" in name:
        raise ApiError(400, f"{label} cannot contain @.")
    return name


def register(insert, name, taken_message):
    data = json_body()
    values = (name(data), email(data), new_password(data))
    try:
        with transaction() as cursor:
            cursor.execute(insert, values)
            return cursor.lastrowid
    except IntegrityError as error:
        if error.errno == errorcode.ER_DUP_ENTRY:
            raise ApiError(409, taken_message) from None
        raise


def find_account(query):
    data = json_body()
    who = text(data, "email_or_username", "Email or name")
    password = data.get("password")
    if not isinstance(password, str) or not password or len(password) > MAX_PASSWORD:
        raise ApiError(400, "Password is required.")
    with transaction() as cursor:
        cursor.execute(query, {"who": who})
        accounts = cursor.fetchall()
    # Agency names are not unique, so more than one account can match.
    for account in accounts:
        if check_password_hash(account["password"], password):
            if account.get("blocked_at"):
                raise ApiError(403, "This account is blocked. Please contact CineBook.")
            session.clear()
            remember(account["password"])
            return account
    raise ApiError(401, "Invalid email/username or password")


@blueprint.post("/user/register")
@limit_attempts
def user_register():
    user_id = register(
        "INSERT INTO users (username, email, password) VALUES (%s, %s, %s)",
        lambda data: account_name(data, "username", "Username"),
        "Email or username already registered",
    )
    return jsonify(message="User registered successfully!", user_id=user_id), 201


@blueprint.post("/user/login")
@limit_attempts
def user_login():
    user = find_account(
        """SELECT user_id, username, password, blocked_at FROM users
           WHERE email = %(who)s OR username = %(who)s
           ORDER BY email = %(who)s DESC LIMIT 5"""
    )
    session["user_id"] = user["user_id"]
    return jsonify(message="Login successful!", user_id=user["user_id"], username=user["username"])


@blueprint.post("/agency/register")
@limit_attempts
def agency_register():
    agency_id = register(
        "INSERT INTO agencies (name, email, password) VALUES (%s, %s, %s)",
        lambda data: account_name(data, "name", "Agency name"),
        "Email already registered",
    )
    return jsonify(message="Agency registered successfully!", agency_id=agency_id), 201


@blueprint.post("/agency/login")
@limit_attempts
def agency_login():
    agency = find_account(
        """SELECT agency_id, name, password, blocked_at FROM agencies
           WHERE email = %(who)s OR name = %(who)s
           ORDER BY email = %(who)s DESC, agency_id LIMIT 5"""
    )
    session["agency_id"] = agency["agency_id"]
    return jsonify(message="Login successful!", agency_id=agency["agency_id"], agency_name=agency["name"])


@blueprint.post("/admin/login")
@limit_attempts
def admin_login():
    admin = find_account("SELECT admin_id, email, password FROM admins WHERE email = %(who)s")
    session["admin_id"] = admin["admin_id"]
    return jsonify(message="Login successful!")


@blueprint.post("/logout")
def logout():
    session.clear()
    return jsonify(message="Logged out.")


@blueprint.get("/session")
def current_session():
    """Who is logged in. The page asks this on load instead of remembering it."""
    found = {kind: logged_in(kind) for kind in ACCOUNTS}
    if not any(found.values()):
        session.clear()
    return jsonify(found)
