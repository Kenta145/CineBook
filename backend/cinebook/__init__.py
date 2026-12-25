from datetime import date

from flask import Flask
from flask.json.provider import DefaultJSONProvider

from . import agency, auth, bookings, config, db, errors, public, site


class JSONProvider(DefaultJSONProvider):
    @staticmethod
    def default(value):
        # Show times are theater-local, so they are sent without a time zone.
        # Flask's own format labels them GMT, which made browsers shift them.
        if isinstance(value, date):
            return value.isoformat()
        return DefaultJSONProvider.default(value)


def create_app():
    app = Flask(__name__, static_folder=None)
    app.json = JSONProvider(app)
    app.config.update(config.load())
    db.init_app(app)
    errors.init_app(app)
    for module in (public, auth, bookings, agency):
        app.register_blueprint(module.blueprint, url_prefix="/api" + (module.blueprint.url_prefix or ""))
    app.register_blueprint(site.blueprint)
    return app
