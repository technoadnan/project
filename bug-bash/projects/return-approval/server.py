"""HTTP API for the shop: one request per line. Locked: the grader uses its own copy."""

from microweb import App

from policy import evaluate

app = App("returns")


@app.route("/evaluate", methods=["POST"])
def batch(req):
    return {"results": evaluate(req.body.decode("utf-8", "replace").split("\n"))}


if __name__ == "__main__":
    app.run()
