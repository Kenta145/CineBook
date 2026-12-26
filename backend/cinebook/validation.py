"""Turn untrusted input into clean values, or explain what is wrong with it."""
import re
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from urllib.parse import urlsplit

from flask import request

from .errors import ApiError

MAX_PRICE = Decimal("99999999.99")


def json_body():
    data = request.get_json()
    if not isinstance(data, dict):
        raise ApiError(400, "Expected a JSON object.")
    return data


def text(data, field, label, max_length=255, required=True):
    value = data.get(field)
    if value is None:
        value = ""
    if not isinstance(value, str):
        raise ApiError(400, f"{label} must be text.")
    value = value.strip()
    if not value and required:
        raise ApiError(400, f"{label} is required.")
    if len(value) > max_length:
        raise ApiError(400, f"{label} must be at most {max_length} characters.")
    return value or None


def integer(data, field, label, low=1, high=2**31 - 1, default=None, required=True):
    value = data.get(field)
    if value is None or value == "":
        if required:
            raise ApiError(400, f"{label} is required.")
        return default
    # Forms send numbers as text. bool is excluded because it is an int in Python.
    if isinstance(value, bool) or not re.fullmatch(r"-?[0-9]{1,10}", str(value)):
        raise ApiError(400, f"{label} must be a whole number.")
    value = int(value)
    if not low <= value <= high:
        raise ApiError(400, f"{label} must be between {low} and {high}.")
    return value


def page_number():
    page = request.args.get("page", default="1")
    if not page.isdecimal() or not 1 <= int(page) <= 100000:
        raise ApiError(400, "Page must be a number from 1.")
    return int(page)


def price(data, field, label="Price"):
    try:
        value = Decimal(str(data.get(field)))
    except InvalidOperation:
        raise ApiError(400, f"{label} must be a number.") from None
    if not value.is_finite() or not 0 < value <= MAX_PRICE or value != round(value, 2):
        raise ApiError(400, f"{label} must be above zero, with at most two decimals.")
    return value


def email(data):
    value = text(data, "email", "Email")
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", value):
        raise ApiError(400, "Enter a valid email address.")
    return value


def web_address(data, field, label):
    value = text(data, field, label, required=False)
    if value:
        try:
            parts = urlsplit(value)
        except ValueError:
            parts = None
        if not parts or parts.scheme not in ("http", "https") or not parts.netloc:
            raise ApiError(400, f"{label} must start with http:// or https://.")
    return value


def optional_date(data, field, label):
    value = text(data, field, label, required=False)
    try:
        return date.fromisoformat(value) if value else None
    except ValueError:
        raise ApiError(400, f"{label} must be a date like 2027-01-31.") from None


def local_datetime(data, field, label):
    value = text(data, field, label)
    try:
        parsed = datetime.fromisoformat(value)
    except ValueError:
        parsed = None
    if parsed is None or parsed.tzinfo:
        raise ApiError(400, f"{label} must be a local date and time like 2027-01-31T18:00.")
    return parsed.replace(microsecond=0)
