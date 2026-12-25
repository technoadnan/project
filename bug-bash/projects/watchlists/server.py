"""HTTP API for the watchlists. Locked: the grader uses its own copy."""

import os
import tempfile

from microweb import App, HTTPError

from watchlists import WatchlistError, WatchlistService

app = App("watchlists")
service = WatchlistService(os.path.join(tempfile.mkdtemp(), "watchlists.db"))


@app.errorhandler(WatchlistError)
def on_error(exc):
    return {"error": exc.error, "message": str(exc)}, exc.status


def user_of(req):
    user = req.headers.get("X-User")
    if not user:
        raise HTTPError(401, "missing_user")
    return user


def body_of(req):
    body = req.json()
    if not isinstance(body, dict):
        raise HTTPError(400, "invalid", "send a JSON object")
    return body


@app.route("/watchlists", methods=["GET", "POST"])
def watchlists(req):
    if req.method == "GET":
        return {"watchlists": service.all(user_of(req))}
    body = body_of(req)
    return service.create(user_of(req), body.get("name"), body.get("movies", [])), 201


@app.route("/watchlists/<int:list_id>", methods=["GET", "PATCH", "DELETE"])
def watchlist(req, list_id):
    user = user_of(req)
    if req.method == "GET":
        return service.get(user, list_id)
    if req.method == "PATCH":
        return service.rename(user, list_id, body_of(req).get("name"))
    service.delete(user, list_id)
    return None, 204


@app.route("/watchlists/<int:list_id>/movies/<int:movie_id>", methods=["PUT", "DELETE"])
def movie(req, list_id, movie_id):
    user = user_of(req)
    if req.method == "PUT":
        return {"movie": movie_id}, 201 if service.add(user, list_id, movie_id) else 200
    if not service.remove(user, list_id, movie_id):
        raise HTTPError(404, "not_found", "this movie isn't on the list")
    return None, 204


if __name__ == "__main__":
    app.run()
