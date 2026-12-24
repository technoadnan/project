"""HTTP API for the loan service. Locked: the grader uses its own copy."""

from microweb import App, HTTPError

from loans import LoanError, LoanService

app = App("loans")
service = LoanService({"ada": 50_00, "bob": 200_00, "cy": 120_00})


@app.errorhandler(LoanError)
def on_error(exc):
    return {"error": exc.error, "message": str(exc)}, exc.status


def field(req, name):
    body = req.json()
    if not isinstance(body, dict) or name not in body:
        raise HTTPError(400, "invalid", f"{name} is missing")
    return body[name]


def user_of(req):
    user = req.headers.get("X-User")
    if not user:
        raise HTTPError(401, "missing_user")
    return user


@app.route("/loans", methods=["POST"])
def create(req):
    return service.create_loan(user_of(req), field(req, "amount")), 201


@app.route("/loans")
def mine(req):
    return {"loans": service.loans_of(user_of(req))}


@app.route("/loans/<int:loan_id>")
def get(req, loan_id):
    return service.get_loan(loan_id)


@app.route("/loans/<int:loan_id>/fund", methods=["POST"])
def fund(req, loan_id):
    return service.fund(loan_id, user_of(req))


@app.route("/loans/<int:loan_id>/repay", methods=["POST"])
def repay(req, loan_id):
    return service.repay(loan_id, field(req, "amount"))


@app.route("/balances/<user>")
def balance(req, user):
    return {"user": user, "balance": service.balance(user)}


if __name__ == "__main__":
    app.run()
