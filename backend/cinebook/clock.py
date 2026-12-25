from datetime import datetime, timedelta, timezone

# Every city on the site is in India, which has one time zone and no clock changes.
INDIA = timezone(timedelta(hours=5, minutes=30))


def now():
    """The current theater-local time, comparable with the stored show times."""
    return datetime.now(INDIA).replace(tzinfo=None)
