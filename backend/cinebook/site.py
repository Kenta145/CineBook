"""Serves the built interface (frontend/dist). Everything else lives under /api."""
from flask import Blueprint, current_app, make_response, send_from_directory
from werkzeug.exceptions import NotFound

from .errors import ApiError

blueprint = Blueprint("site", __name__)

CONTENT_POLICY = "; ".join(
    [
        "default-src 'self'",
        "img-src 'self' data: https: http:",  # agencies link posters from anywhere
        "object-src 'none'",
        "base-uri 'none'",
        "form-action 'self'",
        "frame-ancestors 'none'",
    ]
)


@blueprint.get("/")
@blueprint.get("/<path:address>")
def page(address=""):
    folder = current_app.config["SITE_FOLDER"]
    if address == "api" or address.startswith("api/"):
        raise NotFound()
    # Addresses with a dot are files. The rest are pages, which all start from index.html.
    if "." in address:
        response = send_from_directory(folder, address)
        if address.startswith("assets/"):  # their names change whenever their content does
            response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        return response
    if not (folder / "index.html").is_file():
        raise ApiError(503, "The interface has not been built yet. In the frontend folder: npm install, npm run build")
    response = make_response(send_from_directory(folder, "index.html"))
    response.headers["Cache-Control"] = "no-cache"
    response.headers["Content-Security-Policy"] = CONTENT_POLICY
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response
