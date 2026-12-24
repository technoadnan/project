"""HTTP API with a tiny checker. Locked: the grader uses its own copy."""

from microweb import App, HTTPError

from reviews import ReviewError, ReviewService

app = App("reviews")
WORDS = {"awful", "idiot"}


def checker(text):
    if "outage" in text:
        raise TimeoutError("the checker is down")
    return not WORDS & set(text.lower().split())


service = ReviewService(checker)


@app.errorhandler(ReviewError)
def on_error(exc):
    return {"error": exc.error, "message": str(exc)}, exc.status


def body_of(req):
    body = req.json()
    if not isinstance(body, dict):
        raise HTTPError(400, "invalid", "send a JSON object")
    return body


def user_of(req):
    user = req.headers.get("X-User")
    if not user:
        raise HTTPError(401, "missing_user")
    return user


@app.route("/products/<product>/reviews", methods=["POST"])
def create(req, product):
    return service.create(user_of(req), product, body_of(req).get("text")), 201


@app.route("/reviews/<int:review_id>", methods=["PUT"])
def edit(req, review_id):
    return service.edit(user_of(req), review_id, body_of(req).get("text"))


@app.route("/reviews/<int:review_id>")
def get(req, review_id):
    return service.get(review_id)


if __name__ == "__main__":
    app.run()
