"""Scratch file: print a report with `python test_client.py`."""

from report import Invalid, sales_report
from sample import fill, open_database

REQUESTS = [
    {"from": "2027-03-01", "to": "2027-03-31", "top": 3},
    {"from": "2027-03-01", "to": "2027-05-31", "top": 2, "item": "Jack's lamp"},
    {"from": "2027-03-31", "to": "2027-03-01"},
]

if __name__ == "__main__":
    db = open_database(":memory:")
    fill(db)
    for request in REQUESTS:
        print(request)
        try:
            for name, part in sales_report(db, request).items():
                print(f"  {name:<22}{part}")
        except Invalid as exc:
            print("  refused:", exc)
