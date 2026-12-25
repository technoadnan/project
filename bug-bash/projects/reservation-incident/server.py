"""Starts the API on a copy of the production data. Locked: the grader uses its own copy."""

import os
import tempfile
from contextlib import closing

from app.api import create_app
from app.db import SCHEMA, connect

path = os.path.join(tempfile.mkdtemp(), "reservations.db")
with closing(connect(path)) as db, open("data/production.sql", encoding="utf-8") as dump:
    db.executescript(SCHEMA + dump.read())
app = create_app(path)

if __name__ == "__main__":
    app.run()
