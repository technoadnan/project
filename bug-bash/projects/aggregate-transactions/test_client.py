"""Scratch file: run the two examples with `python test_client.py`."""

from csv_files import read_contracts, read_transactions, write_rows
from payouts import payout_rows

if __name__ == "__main__":
    with open("data/transactions.csv", encoding="utf-8") as transactions, open("data/contracts.csv", encoding="utf-8") as contracts:
        rows = payout_rows(read_transactions(transactions), read_contracts(contracts))
    print(write_rows(rows))
    print("total", sum(row.amount for row in rows))
