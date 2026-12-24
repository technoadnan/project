"""Scratch file: ask for a few routes with `python test_client.py`."""

import os

from rates import RateBook, RateError

PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "morning.txt")

if __name__ == "__main__":
    book = RateBook()
    with open(PATH, encoding="utf-8") as lines:
        print("registered:", book.load(line.rstrip("\n") for line in lines))
    for source, target in (("EUR", "JPY"), ("USD", "CHF"), ("CAD", "GBP"), ("EUR", "XXX")):
        print(f"\n{source} to {target}")
        try:
            for route in book.short_routes(source, target):
                print("  short:", " > ".join(route["path"]), route["rate"])
        except RateError as exc:
            print("  short:", type(exc).__name__, exc)
        try:
            route = book.best(source, target)
            print("  best: ", " > ".join(route["path"]), route["rate"])
        except RateError as exc:
            print("  best: ", type(exc).__name__, exc)
