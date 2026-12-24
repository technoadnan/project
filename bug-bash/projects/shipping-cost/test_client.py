"""Scratch file: load the example and ask for costs with `python test_client.py`."""

from tariffs import TariffError, Tariffs

ORDERS = [
    ("DE", [("lamp", 12)]),
    ("DE", [("lamp", 2), ("sofa", 1), ("lamp", 10)]),
    ("NO", [("lamp", 3)]),
    ("FR", [("lamp", 1)]),
]

if __name__ == "__main__":
    tariffs = Tariffs()
    with open("data/tariffs.txt", encoding="utf-8") as file:
        tariffs.load(file.read())
    for country, items in ORDERS:
        try:
            print(country, items, "->", tariffs.quote(country, items))
        except TariffError as exc:
            print(country, items, "->", type(exc).__name__, exc)
    try:
        tariffs.load("# a gap\nFR lamp 1-5 each 300\nFR lamp 7-* each 200\n")
    except TariffError as exc:
        print("refused:", exc)
