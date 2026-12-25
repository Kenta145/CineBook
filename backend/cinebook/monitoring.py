"""One log line per request, and an id that links an error message to its log."""
import json
import logging
import sys
import time
import uuid

from flask import g, request

log = logging.getLogger("cinebook.requests")
QUIET = ("/api/healthz", "/assets/")


def init_app(app, production):
    if production:
        logging.basicConfig(
            stream=sys.stdout, level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s"
        )

    @app.before_request
    def start():
        g.request_id = uuid.uuid4().hex[:12]
        g.started = time.perf_counter()

    @app.after_request
    def finish(response):
        response.headers["X-Request-ID"] = g.request_id
        if not request.path.startswith(QUIET):
            # The path only: addresses can carry private details after the "?".
            entry = {
                "request_id": g.request_id,
                "method": request.method,
                "path": request.path,
                "status": response.status_code,
                "ms": round((time.perf_counter() - g.started) * 1000, 1),
            }
            log.info(json.dumps(entry))
        return response
