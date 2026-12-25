"""HTTP API of the website. Locked: the grader uses its own copy."""

import json
from pathlib import Path

from microweb import App, HTTPError

from recommend import InvalidInput, recommend

DATA = Path(__file__).resolve().parent / "data"
CATALOG = json.loads((DATA / "catalog.json").read_text())
USERS = {user["id"]: user for user in json.loads((DATA / "users.json").read_text())}

app = App("movies")


@app.errorhandler(InvalidInput)
def invalid(exc):
    return {"error": "invalid", "message": str(exc)}, 400


@app.route("/users/<int:user_id>/recommendations")
def recommendations(req, user_id):
    if user_id not in USERS:
        raise HTTPError(404, "not_found")
    try:
        limit = int(req.query.get("limit", "10"))
    except ValueError:
        raise InvalidInput("limit must be a whole number from 1 to 50") from None
    return {"movies": recommend(CATALOG, USERS[user_id], limit)}


if __name__ == "__main__":
    app.run()
