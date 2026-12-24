"""Fills a database with sales. Locked: the grader uses its own copy."""

import os
import random
import sqlite3

SCHEMA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "schema.sql")
NAMES = ["Ada", "Bob", "Cy", "Dana", "Eli", "Fay", "Gus", "Ada", "Hal", "Ivy", "Jo", "Kim"]
ITEMS = {"lamp": 2490, "chair": 7900, "Jack's lamp": 5900, "rug": 12900, "cup": 890, "shelf": 8900}


def open_database(path):
    """A database with the tables, but without any rows."""
    db = sqlite3.connect(path)
    with open(SCHEMA, encoding="utf-8") as schema:
        db.executescript(schema.read())
    return db


def fill(db, sales=400):
    """Some hundred sales in the spring of 2027, the same ones every time."""
    chance = random.Random(27)
    db.executemany("INSERT INTO customers VALUES (?, ?, ?)",
                   [(n, name, chance.choice(["north", "south", "west"])) for n, name in enumerate(NAMES, 1)])
    db.executemany("INSERT INTO items VALUES (?, ?)", enumerate(ITEMS, 1))
    prices = list(ITEMS.values())
    for n in range(1, sales + 1):
        item = chance.randint(1, len(ITEMS))
        when = f"2027-{chance.randint(2, 5):02}-{chance.randint(1, 28):02} {chance.randint(8, 19):02}:{chance.randint(0, 59):02}:00"
        status = chance.choice(["open", "paid", "paid", "shipped", "shipped", "cancelled"])
        db.execute("INSERT INTO sales VALUES (?, ?, ?, ?, ?, ?, ?)",
                   (n, chance.randint(1, len(NAMES)), item, chance.randint(1, 5), prices[item - 1], status, when))
    db.commit()
