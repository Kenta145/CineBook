from flask import jsonify
from werkzeug.exceptions import HTTPException


class ApiError(Exception):
    """A problem to explain to the person using the site."""

    def __init__(self, status, message):
        super().__init__(message)
        self.status = status
        self.message = message


def init_app(app):
    @app.errorhandler(ApiError)
    def api_error(error):
        return jsonify(error=error.message), error.status

    @app.errorhandler(HTTPException)
    def http_error(error):
        return jsonify(error=error.description), error.code

    @app.errorhandler(Exception)
    def unexpected_error(error):
        app.logger.exception("Unhandled error")
        return jsonify(error="Something went wrong. Please try again."), 500
