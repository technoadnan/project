"""The HTTP part. Locked: the grader uses its own copy."""

import os
import sqlite3
import tempfile

from microweb import App, HTTPError

from report import Invalid, sales_report
from sample import fill, open_database

app = App("sales report")
path = os.path.join(tempfile.mkdtemp(), "sales.db")
database = open_database(path)
fill(database)
database.close()


@app.errorhandler(Invalid)
def invalid(exc):
    return {"error": "invalid", "message": str(exc)}, 400


@app.route("/reports", methods=["POST"])
def create(req):
    request = req.json()
    if not isinstance(request, dict):
        raise HTTPError(400, "invalid", "send an object with from and to")
    db = sqlite3.connect(path)
    try:
        return sales_report(db, request)
    finally:
        db.close()


if __name__ == "__main__":
    app.run()
