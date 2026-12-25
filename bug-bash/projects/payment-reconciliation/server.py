"""HTTP adapter for accounting and the bank job. Locked: the grader uses its own copy."""

from microweb import App

from reconcile import Invalid, ReconcileError, Reconciler

app = App("reconcile")
service = Reconciler()


@app.errorhandler(ReconcileError)
def on_error(exc):
    return {"error": exc.error, "message": str(exc)}, exc.status


def list_of(req, name):
    body = req.json()
    items = body.get(name) if isinstance(body, dict) else None
    if not isinstance(items, list):
        raise Invalid(f"{name} must be a list")
    return items


@app.route("/invoices", methods=["GET", "POST"])
def invoices(req):
    if req.method == "GET":
        return {"open": service.open_ids()}
    return {"registered": service.register(list_of(req, "invoices"))}, 201


@app.route("/payments", methods=["POST"])
def payments(req):
    return {"results": service.pay(list_of(req, "lines"), req.headers.get("Idempotency-Key"))}


if __name__ == "__main__":
    app.run()
