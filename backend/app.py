"""Start the site with `python backend/app.py`, then open http://127.0.0.1:5000."""
import os

from cinebook import create_app

app = create_app()

if __name__ == "__main__":
    app.run(
        port=int(os.environ.get("PORT", 5000)),
        debug=os.environ.get("FLASK_DEBUG") == "1",
    )
