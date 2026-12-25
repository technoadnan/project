"""The HTTP part of the form. Locked: the grader uses its own copy."""

from datetime import date

from microweb import App, HTTPError

from form import PaymentForm, UnknownField
from page import render

app = App("payment form")
form = PaymentForm(date.today().year)


@app.errorhandler(UnknownField)
def unknown_field(exc):
    return {"error": "unknown_field"}, 404


@app.route("/")
def page(req):
    return render(form.snapshot())


@app.route("/form", methods=["GET", "DELETE"])
def state(req):
    if req.method == "DELETE":
        form.reset()
    return form.snapshot()


@app.route("/form/<field>", methods=["PUT"])
def change(req, field):
    body = req.json()
    if not isinstance(body, dict) or not isinstance(body.get("value"), str):
        raise HTTPError(400, "invalid", "value must be a text")
    form.change(field, body["value"])
    return form.snapshot()


@app.route("/form/<field>/blur", methods=["POST"])
def blur(req, field):
    form.blur(field)
    return form.snapshot()


if __name__ == "__main__":
    app.run()
