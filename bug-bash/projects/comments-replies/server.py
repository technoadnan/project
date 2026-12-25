"""HTTP API for the comment service. Locked: the grader uses its own copy."""

from microweb import App, HTTPError

from comments import CommentService, NotFound

app = App("comments")
service = CommentService()


@app.errorhandler(ValueError)
def bad_request(exc):
    return {"error": "invalid", "message": str(exc)}, 400


@app.errorhandler(NotFound)
def not_found(exc):
    return {"error": "not_found", "message": str(exc)}, 404


def fields(req):
    body = req.json()
    if not isinstance(body, dict):
        raise HTTPError(400, "invalid", "send a JSON object")
    return body.get("author"), body.get("text")


@app.route("/posts/<post_id>/comments", methods=["POST"])
def add_comment(req, post_id):
    return service.add_comment(post_id, *fields(req)), 201


@app.route("/comments/<int:comment_id>/replies", methods=["POST"])
def add_reply(req, comment_id):
    return service.add_reply(comment_id, *fields(req)), 201


@app.route("/posts/<post_id>/comments", methods=["GET"])
def get_thread(req, post_id):
    return {"comments": service.get_thread(post_id)}


if __name__ == "__main__":
    app.run()
