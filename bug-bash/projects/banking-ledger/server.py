"""HTTP API that adds the time. Locked: the grader uses its own copy."""

import time

from microweb import App, HTTPError

from ledger import Ledger, LedgerError

app = App("ledger")
ledger = Ledger()


def now():
    return int(time.time())


@app.errorhandler(LedgerError)
def on_error(exc):
    return {"error": exc.error, "message": str(exc)}, exc.status


def fields(req, *names):
    body = req.json()
    if not isinstance(body, dict) or any(name not in body for name in names):
        raise HTTPError(400, "invalid", f"send an object with {', '.join(names)}")
    return [body[name] for name in names]


@app.route("/accounts", methods=["POST"])
def create(req):
    name, = fields(req, "name")
    ledger.create_account(now(), name)
    return {"name": name}, 201


@app.route("/accounts/<name>/deposits", methods=["POST"])
def deposit(req, name):
    return {"balance": ledger.deposit(now(), name, *fields(req, "amount"))}


@app.route("/accounts/<name>/payments", methods=["POST"])
def schedule(req, name):
    return {"id": ledger.schedule(now(), name, *fields(req, "amount", "delay"))}, 201


@app.route("/payments/<payment_id>", methods=["DELETE"])
def cancel(req, payment_id):
    ledger.cancel(now(), payment_id)
    return None, 204


@app.route("/transfers", methods=["POST"])
def transfer(req):
    items, = fields(req, "transfers")
    ledger.transfer(now(), [(item["source"], item["target"], item["amount"]) for item in items])
    return {"ok": True}


@app.route("/spenders")
def spenders(req):
    return {"spenders": ledger.top_spenders(now(), 10)}


if __name__ == "__main__":
    app.run()
