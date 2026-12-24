"""HTTP API for the reset pages. Locked: the grader uses its own copy."""

from microweb import App, HTTPError

from config import load_settings
from reset import ResetError, ResetService, UnknownUser
from store import UserStore, new_user

app = App("reset")
store = UserStore([new_user("ada@example.com", "correct horse"), new_user("bob@example.com", "battery staple")])
service = ResetService(store, load_settings({"AUTH_URL": "http://localhost:8080/Accounts/"}))


@app.errorhandler(ResetError)
def on_error(exc):
    return {"error": exc.error, "message": str(exc)}, exc.status


def body_of(req):
    body = req.json()
    if not isinstance(body, dict):
        raise HTTPError(400, "invalid", "send a JSON object")
    return body


@app.route("/password/forgot", methods=["POST"])
def forgot(req):
    try:
        print("mail:", service.request_reset(body_of(req).get("email")))
    except UnknownUser:
        pass
    return {"message": "If this address has an account, a mail is on its way."}, 202


@app.route("/password/reset", methods=["POST"])
def reset(req):
    body = body_of(req)
    service.reset_password(body.get("email"), body.get("code"), body.get("password"))
    return {"message": "Your password has been changed."}


if __name__ == "__main__":
    app.run()
