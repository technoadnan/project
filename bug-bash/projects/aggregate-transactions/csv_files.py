"""Reads and writes CSV. Locked: the grader uses its own copy."""

import csv
import io

from models import Contract, Row, Transaction


def _records(lines, kind, *numbers):
    for record in csv.DictReader(lines):
        yield kind(**{name: int(value) if name in numbers else value for name, value in record.items()})


def read_transactions(lines):
    """The transactions in a file, one after the other."""
    return _records(lines, Transaction, "amount")


def read_contracts(lines):
    """The contracts in a file, one after the other."""
    return _records(lines, Contract, "value")


def write_rows(rows):
    """The rows as the text of a CSV file."""
    out = io.StringIO()
    writer = csv.writer(out, lineterminator="\n")
    writer.writerow(Row._fields)
    writer.writerows(rows)
    return out.getvalue()
