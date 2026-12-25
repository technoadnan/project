"""HTTP API for the website and the import. Locked: the grader uses its own copy."""

from microweb import App, HTTPError

from follows import FollowError, FollowService

app = App("follows")
service = FollowService()


@app.errorhandler(FollowError)
def on_error(exc):
    return {"error": exc.error, "message": str(exc)}, exc.status


def user_of(req):
    user = req.headers.get("X-User")
    if not user:
        raise HTTPError(401, "missing_user")
    return user


@app.route("/follows", methods=["POST", "DELETE"])
def follows(req):
    body = req.json()
    actor = body.get("actor") if isinstance(body, dict) else None
    if req.method == "POST":
        return {"following": True}, 201 if service.follow(user_of(req), actor) else 200
    service.unfollow(user_of(req), actor)
    return {"following": False}


@app.route("/movies", methods=["POST"])
def movies(req):
    return {"ok": True}, 201 if service.add_movie(req.json()) else 200


@app.route("/inbox")
def inbox(req):
    return {"messages": service.inbox(user_of(req))}


if __name__ == "__main__":
    app.run()
