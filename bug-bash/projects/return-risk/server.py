"""HTTP API in front of risk.py. Locked: the grader uses its own copy."""

from microweb import App, HTTPError

from risk import InvalidReturn, assess, assess_batch

app = App("risk")


@app.errorhandler(InvalidReturn)
def invalid(exc):
    return {"error": "invalid", "message": str(exc)}, 400


@app.route("/assessments", methods=["POST"])
def one(req):
    body = req.json()
    if not isinstance(body, dict):
        raise HTTPError(400, "invalid", "send a JSON object")
    return assess(body)


@app.route("/batches", methods=["POST"])
def many(req):
    body = req.json()
    if not isinstance(body, list) or not all(isinstance(item, dict) for item in body):
        raise HTTPError(400, "invalid", "send a JSON list of objects")
    return {"results": assess_batch(item for item in body)}


if __name__ == "__main__":
    app.run()
