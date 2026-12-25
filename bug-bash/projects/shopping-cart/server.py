"""The HTTP part of the shop. Locked: the grader uses its own copy."""

from microweb import App, HTTPError

from cart import Cart, CartError
from catalogue import CATALOGUE
from page import render

app = App("shop")
cart = Cart(CATALOGUE)


@app.errorhandler(CartError)
def on_error(exc):
    return {"error": exc.error, "message": str(exc)}, exc.status


def body_of(req):
    body = req.json()
    if not isinstance(body, dict):
        raise HTTPError(400, "invalid", "send a JSON object")
    return body


@app.route("/")
def page(req):
    return render(cart.snapshot())


@app.route("/cart")
def snapshot(req):
    return cart.snapshot()


@app.route("/cart/lines", methods=["POST"])
def add(req):
    body = body_of(req)
    cart.add(body.get("product"), body.get("size"), body.get("quantity", 1))
    return cart.snapshot(), 201


@app.route("/cart/lines/<product>/<size>", methods=["PUT"])
def update(req, product, size):
    cart.update(product, size, body_of(req).get("quantity"))
    return cart.snapshot()


if __name__ == "__main__":
    app.run()
