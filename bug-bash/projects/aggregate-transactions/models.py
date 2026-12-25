"""The types. Locked: the grader uses its own copy."""

from typing import NamedTuple


class Transaction(NamedTuple):
    id: str
    customer: str
    merchant: str
    card: str  # the type of the card, like visa
    date: str  # the day of the payout, like 2027-03-05
    amount: int  # cents, negative for a refund


class Receivable(NamedTuple):
    merchant: str
    card: str
    date: str
    amount: int


class Contract(NamedTuple):
    id: str
    merchant: str
    card: str
    date: str
    kind: str  # "fixed" or "percent"
    value: int  # cents, or hundredths of a percent


class Row(NamedTuple):
    to: str  # the id of a contract, or the merchant
    merchant: str
    card: str
    date: str
    amount: int
