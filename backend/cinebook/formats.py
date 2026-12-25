"""How a movie can be shown. A screen offers some of these; a show uses one."""
from .errors import ApiError

FORMATS = ("2D", "3D", "IMAX", "4DX")


def split(stored):
    return [name for name in FORMATS if name in stored.split(",")]


def chosen(value):
    """Check a list of formats and turn it into its stored form."""
    if (
        not isinstance(value, list)
        or not value
        or not all(isinstance(name, str) and name in FORMATS for name in value)
        or len(set(value)) != len(value)
    ):
        raise ApiError(400, f"Choose at least one format: {', '.join(FORMATS)}.")
    return ",".join(name for name in FORMATS if name in value)
