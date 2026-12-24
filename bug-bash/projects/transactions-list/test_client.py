"""Scratch file: show the page with each filter with `python test_client.py`."""

from page import render
from transactions import TransactionList

MARCH = [
    {"id": "t1", "kind": "debit", "location": "Blue Door, Oslo", "amount": "€18.50", "date": "2 Mar", "note": "card 4242"},
    {"id": "t2", "kind": "credit", "location": "Salary", "amount": "€3,200.00", "date": "3 Mar"},
    {"id": "t3", "kind": "debit", "location": "Café Nord", "amount": "€4.20", "date": "3 Mar"},
]

if __name__ == "__main__":
    history = TransactionList()
    print(render(history.snapshot()), "\n")
    history.load(MARCH)
    for name in ("debit", "credit", "all"):
        history.show(name)
        print(render(history.snapshot()), "\n")
