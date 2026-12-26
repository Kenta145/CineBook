import os
from datetime import date

from flask import Flask
from flask.json.provider import DefaultJSONProvider
from werkzeug.middleware.proxy_fix import ProxyFix

from . import admin, agency, auth, bookings, config, db, discounts, errors, monitoring, payments, profile, public, reviews, sales, site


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
    proxies = int(os.environ.get("TRUSTED_PROXIES", 0))
    if proxies:
        # Without this, everyone behind the web server shares one login limit.
        app.wsgi_app = ProxyFix(app.wsgi_app, x_for=proxies, x_proto=proxies)
    monitoring.init_app(app, production=config.is_production())
    db.init_app(app)
    errors.init_app(app)
    for module in (public, auth, bookings, payments, discounts, agency, sales, admin, reviews, profile):
        app.register_blueprint(module.blueprint, url_prefix="/api" + (module.blueprint.url_prefix or ""))
    app.register_blueprint(site.blueprint)
    return app
