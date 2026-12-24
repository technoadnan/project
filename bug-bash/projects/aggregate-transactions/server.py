"""The HTTP part. Locked: the grader uses its own copy."""

from microweb import App, HTTPError

from csv_files import read_contracts, read_transactions, write_rows
from payouts import payout_rows

app = App("payouts")


@app.route("/payouts", methods=["POST"])
def create(req):
    """Send {"transactions": "…", "contracts": "…"} with the texts of two CSV files."""
    body = req.json()
    try:
        transactions = list(read_transactions(body["transactions"].splitlines()))
        contracts = list(read_contracts(body["contracts"].splitlines()))
    except (TypeError, KeyError, ValueError, AttributeError) as exc:
        raise HTTPError(400, "invalid", f"can't read the files: {exc}") from None
    return write_rows(payout_rows(transactions, contracts)), 200, {"Content-Type": "text/csv"}


if __name__ == "__main__":
    app.run()
