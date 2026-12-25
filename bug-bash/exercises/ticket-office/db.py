import sqlite3

SCHEMA = """
CREATE TABLE shows (
    id INTEGER PRIMARY KEY,
    title TEXT NOT NULL,
    price INTEGER NOT NULL,       -- of one ticket, in cents
    seats_left INTEGER NOT NULL
);
CREATE TABLE orders (
    id INTEGER PRIMARY KEY,
    show_id INTEGER NOT NULL REFERENCES shows(id),
    customer TEXT NOT NULL,
    tickets INTEGER NOT NULL,
    paid INTEGER NOT NULL,        -- in cents
    state TEXT NOT NULL           -- 'paid' or 'refunded'
);
CREATE TABLE extras (
    id INTEGER PRIMARY KEY,
    order_id INTEGER NOT NULL REFERENCES orders(id),
    name TEXT NOT NULL,
    price INTEGER NOT NULL
);
"""


def connect(path=":memory:"):
    """Open the database. Every statement is saved at once, and all other customers see it."""
    db = sqlite3.connect(path, isolation_level=None)
    db.row_factory = sqlite3.Row
    db.executescript(SCHEMA)
    return db


def add_show(db, title, price, seats):
    return db.execute("INSERT INTO shows (title, price, seats_left) VALUES (?, ?, ?)", (title, price, seats)).lastrowid


def seats_left(db, show_id):
    return db.execute("SELECT seats_left FROM shows WHERE id = ?", (show_id,)).fetchone()["seats_left"]
