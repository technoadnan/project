"""Scratch file: try the matching with `python test_client.py`."""

from reconcile import Reconciler

INVOICES = [
    {"id": "INV-1", "amount": "120.00", "due": "2026-03-10"},
    {"id": "INV-12", "amount": "80.00", "due": "2026-03-05"},
    {"id": "INV-3", "amount": "119.80", "due": "2026-03-01"},
]
LINES = ["p1,80.00,for inv-12, thanks", "p2,120.00,no idea which one", "p3,119.99,", "p4,5.00,coffee"]

if __name__ == "__main__":
    service = Reconciler()
    print("registered:", service.register(INVOICES))
    for attempt in range(2):
        print("attempt", attempt + 1)
        for result in service.pay(LINES, key="night-1"):
            print("  ", result)
    print("still open:", service.open_ids())
