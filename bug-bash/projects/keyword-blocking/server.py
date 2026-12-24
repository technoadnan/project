"""HTTP API for the forum and its moderators. Locked: the grader uses its own copy."""

from microweb import App, HTTPError

from gate import Gate, InvalidPost, InvalidSettings

app = App("gate")
gate = Gate(["spam", "buy now"])


@app.errorhandler(InvalidPost)
@app.errorhandler(InvalidSettings)
def invalid(exc):
    return {"error": "invalid", "message": str(exc)}, 400


def body_of(req):
    body = req.json()
    if not isinstance(body, dict):
        raise HTTPError(400, "invalid", "send a JSON object")
    return body


def moderators_only(req):
    if req.headers.get("X-Role") != "moderator":
        raise HTTPError(403, "forbidden")


@app.route("/users/<user>/posts", methods=["POST"])
def check(req, user):
    answer = gate.check(user, body_of(req).get("text"))
    return answer, 200 if answer["allowed"] else 403


@app.route("/users/<user>")
def status(req, user):
    moderators_only(req)
    return gate.status(user)


@app.route("/users/<user>/block", methods=["PUT", "DELETE"])
def block(req, user):
    moderators_only(req)
    if req.method == "PUT":
        gate.block(user)
    else:
        gate.unblock(user)
    return gate.status(user)


@app.route("/settings", methods=["PATCH"])
def settings(req):
    moderators_only(req)
    body = body_of(req)
    gate.configure(body.get("keywords"), body.get("max_strikes"))
    return {"ok": True}


if __name__ == "__main__":
    app.run()
