"""Scratch file: fill in the form with `python test_client.py`."""

from form import PaymentForm
from page import render

STEPS = [("number", "4242 4242 4242 4241"), ("name", "José O'Neil"), ("month", "4"), ("year", "2030"), ("cvv", "123")]

if __name__ == "__main__":
    form = PaymentForm(current_year=2027)
    for field, value in STEPS:
        form.change(field, value)
        form.blur(field)
    print(render(form.snapshot()), "\n")
    form.change("number", "4242 4242 4242 4242")
    form.change("month", "04")
    print(render(form.snapshot()))
