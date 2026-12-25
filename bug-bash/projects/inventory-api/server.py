"""Starts the API for two shops. Locked: the grader uses its own copy."""

from api import make_app
from minimongo import Database

app = make_app(Database(), {"lamp-token": "lamps", "tea-token": "tea"})

if __name__ == "__main__":
    app.run()
