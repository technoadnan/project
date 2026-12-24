"""HTTP API for the queries. Locked: the grader uses its own copy."""

from microweb import App

from rates import RateBook, RateError

app = App("rates")
book = RateBook()


@app.errorhandler(RateError)
def on_error(exc):
    return {"error": exc.error, "message": str(exc)}, exc.status


@app.route("/rates", methods=["POST"])
def load(req):
    return {"registered": book.load(req.body.decode("utf-8", "replace").splitlines())}, 201


@app.route("/rates/<source>/<target>")
def direct(req, source, target):
    return {"rate": book.direct(source, target)}


@app.route("/routes/<source>/<target>")
def routes(req, source, target):
    return {"routes": book.short_routes(source, target)}


@app.route("/best/<source>/<target>")
def best(req, source, target):
    return book.best(source, target)


if __name__ == "__main__":
    app.run()
