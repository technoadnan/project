"""Starts the API on a fresh database. Locked: the grader uses its own copy."""

import os
import tempfile

from api import create_app
from shortener import Shortener

app = create_app(Shortener(os.path.join(tempfile.mkdtemp(), "links.db")))

if __name__ == "__main__":
    app.run()
