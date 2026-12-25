"""The HTTP API. Locked: the grader uses its own copy."""

from microweb import App, HTTPError

from tariffs import BadBatch, TariffError, Tariffs

app = App("shipping")
tariffs = Tariffs()


@app.errorhandler(TariffError)
def on_error(exc):
    body = {"error": exc.error, "message": str(exc)}
    if isinstance(exc, BadBatch):
        body["line"] = exc.line
    return body, exc.status


@app.route("/tariffs", methods=["PUT"])
def load(req):
    tariffs.load(req.body.decode("utf-8"))
    return {"ok": True}


@app.route("/quotes", methods=["POST"])
def quote(req):
    body = req.json()
    try:
        items = [(item["product"], item["quantity"]) for item in body["items"]]
        country = body["country"]
    except (TypeError, KeyError):
        raise HTTPError(400, "invalid", "send a country and items with product and quantity") from None
    return tariffs.quote(country, items)


if __name__ == "__main__":
    app.run()
