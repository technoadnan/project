"""The HTTP API. Locked: the grader uses its own copy."""

import os
import tempfile

from microweb import App, HTTPError

from accounts import AccountError, AccountStore

app = App("payments")
store = AccountStore(os.path.join(tempfile.mkdtemp(), "bank.db"))


@app.errorhandler(AccountError)
def on_error(exc):
    return {"error": exc.error, "message": str(exc)}, exc.status


def field(req, name):
    body = req.json()
    if not isinstance(body, dict) or name not in body:
        raise HTTPError(400, "invalid", f"send an object with {name}")
    return body[name]


@app.route("/accounts", methods=["POST"])
def create(req):
    return store.create(field(req, "name")), 201


@app.route("/accounts/<int:account_id>")
def get(req, account_id):
    return store.get(account_id)


@app.route("/accounts/<int:account_id>/payments", methods=["POST"])
def pay(req, account_id):
    return store.pay(account_id, field(req, "amount")), 201


if __name__ == "__main__":
    app.run()
