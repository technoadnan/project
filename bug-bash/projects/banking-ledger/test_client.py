"""Scratch file: play through a day with `python test_client.py`."""

from ledger import Ledger, LedgerError

if __name__ == "__main__":
    ledger = Ledger()
    for name in ("ada", "bob", "cy"):
        ledger.create_account(1, name)
    ledger.deposit(2, "ada", 500)
    ledger.schedule(3, "ada", 200, delay=10)
    ledger.transfer(5, [("ada", "bob", 100), ("bob", "cy", 40)])
    print("at 12:", ledger.balance_at(20, "ada", 12), " at 13:", ledger.balance_at(20, "ada", 13))
    print("spenders:", ledger.top_spenders(21, 3))
    try:
        ledger.transfer(22, [("ada", "bob", 100), ("cy", "bob", 1000)])
    except LedgerError as exc:
        print("refused:", exc)
    print("ada still has", ledger.balance_at(23, "ada", 23))
    ledger.merge(30, "bob", "cy")
    print("bob after the merge:", ledger.balance_at(31, "bob", 31), " cy before it:", ledger.balance_at(31, "cy", 29))
