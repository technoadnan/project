"""HTTP adapter for the issue service. Locked: the grader uses its own copy."""

from microweb import App, HTTPError

from issues import Invalid, IssueError, IssueService

app = App("issues")
service = IssueService({"website": {"ada": "editor", "bob": "viewer", "cy": "editor"}, "secret": {"cy": "editor"}})


@app.errorhandler(IssueError)
def on_error(exc):
    return {"error": exc.error, "message": str(exc)}, exc.status


def user_of(req):
    user = req.headers.get("X-User")
    if not user:
        raise HTTPError(401, "missing_user")
    return user


def number(text, name):
    if text is None:
        raise Invalid(f"{name} is missing")
    try:
        return int(text)
    except ValueError:
        raise Invalid(f"{name} must be a number") from None


@app.route("/projects/<project>/issues", methods=["POST"])
def create(req, project):
    issue, created = service.create(user_of(req), project, req.json(), req.headers.get("Idempotency-Key"))
    return issue, 201 if created else 200


@app.route("/projects/<project>/issues/<int:issue_id>")
def get(req, project, issue_id):
    return service.get(user_of(req), project, issue_id)


@app.route("/projects/<project>/issues/<int:issue_id>", methods=["PATCH"])
def set_status(req, project, issue_id):
    body = req.json()
    status = body.get("status") if isinstance(body, dict) else None
    return service.set_status(user_of(req), project, issue_id, status, number(req.headers.get("If-Match"), "If-Match"))


@app.route("/projects/<project>/issues")
def list_issues(req, project):
    limit = number(req.query.get("limit", "20"), "limit")
    return service.list(user_of(req), project, limit, req.query.get("cursor"))


if __name__ == "__main__":
    app.run()
