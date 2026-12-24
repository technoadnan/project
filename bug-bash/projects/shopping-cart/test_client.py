"""Scratch file: show the page after a few steps with `python test_client.py`."""

from cart import Cart, CartError
from catalogue import CATALOGUE
from page import render

if __name__ == "__main__":
    cart = Cart(CATALOGUE)
    cart.add("tee", "M", 2)
    cart.add("coat", "L")
    cart.add("tee", "S")
    cart.add("tee", "M")
    cart.update("coat", "L", 2)
    try:
        cart.add("scarf", "XL")
    except CartError as exc:
        print("refused:", exc, "\n")
    print(render(cart.snapshot()))
