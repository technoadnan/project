"""The HTTP part. Locked: the grader uses its own copy."""

from microweb import App

from page import render
from transactions import InvalidTransaction, TransactionList, UnknownFilter

app = App("transactions")
history = TransactionList()


@app.errorhandler(InvalidTransaction)
def invalid(exc):
    return {"error": "invalid_transaction", "message": str(exc)}, 400


@app.errorhandler(UnknownFilter)
def unknown_filter(exc):
    return {"error": "unknown_filter", "message": str(exc)}, 404


@app.route("/")
def page(req):
    return render(history.snapshot())


@app.route("/transactions", methods=["GET", "PUT"])
def transactions(req):
    if req.method == "PUT":
        body = req.json()
        history.load(body if isinstance(body, list) else [body])
    return history.snapshot()


@app.route("/filter/<name>", methods=["PUT"])
def switch(req, name):
    history.show(name)
    return history.snapshot()


if __name__ == "__main__":
    app.run()
