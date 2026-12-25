name = "Check, then act"
idea = "Between the check and the change, somebody else gets in. Both see that something is free, and both take it."
clues = [
    "It only happens now and then, mostly when a lot is going on.",
    "The last ticket is sold twice.",
    "First a question, then a change: an `if` or a `SELECT`, with no lock around the two.",
]
test = "Stop after the check, let a second caller in, and then go on."
tags = ["concurrency", "race condition", "lock", "transaction"]
rules = ["rate-limiter:atomic", "url-shortener:unique_insert", "reservation-incident:one_transaction", "inventory-api:version_checked"]

example = dict(
    file="tickets.py",
    story="Many people buy tickets at the same time, but nobody gets one that is already sold.",
    code=r'''
from threading import Lock


class Tickets:
    def __init__(self, left):
        self.left = left
        self.lock = Lock()

    def buy(self):
        """True if there was a ticket left."""
        if self.left > 0:
            self.left -= 1
            return True
        return False
''',
    checks=["tickets = Tickets(1)\ntickets.buy() == True", "tickets = Tickets(0)\ntickets.buy() == False",
            "tickets = Tickets(1)\nsorted(at_once(tickets.buy, tickets.buy)) == [False, True]"],
    look="One buyer after the other is fine. When two come at once, both get the last ticket.",
    suspect=("There is a gap between these two lines. A second buyer who comes right then still sees one ticket.",
             ["if self.left > 0", "self.left -= 1"]),
    test=("Play it by hand: first both look, then both take.",
          ["left = 1\nana_sees_one = left > 0\nben_sees_one = left > 0\nif ana_sees_one:\n    left -= 1\nif ben_sees_one:\n    left -= 1\nleft"]),
    fix=[("        if self.left > 0:\n            self.left -= 1\n            return True\n        return False\n",
          "        with self.lock:\n            if self.left > 0:\n                self.left -= 1\n                return True\n            return False\n")],
    why="Check and change belong together. With the lock, the second buyer waits until the first one is done with both, and then sees 0.",
)

problems = [
    dict(
        title="Count the visitors", level="easy", file="visits.py",
        story="Every visit is counted, even if two people come at the same moment.",
        code=r'''
from threading import Lock


class Visits:
    def __init__(self):
        self.count = 0
        self.lock = Lock()

    def add(self):
        before = self.count
        self.count = before + 1
''',
        checks=["visits = Visits()\nvisits.add()\nvisits.add()\nvisits.count == 2",
                "visits = Visits()\nat_once(visits.add, visits.add)\nvisits.count == 2"],
        hint="Both read the count before one of them has written it. Which number do both of them write?",
        fix=[("        before = self.count\n        self.count = before + 1\n",
              "        with self.lock:\n            before = self.count\n            self.count = before + 1\n")],
        why="Both read 0 and both wrote 1, so one visit was lost. `self.count += 1` has the same gap, even though it's a single line.",
    ),
    dict(
        title="Book a room", level="medium", file="rooms.py",
        story="The rooms are in a database. A room without a guest is free, and only one person can book it. There is no lock here, because several servers use the database.",
        code=r'''
import sqlite3


class Rooms:
    def __init__(self):
        self.db = sqlite3.connect(":memory:")
        self.db.execute("CREATE TABLE rooms (name, guest)")
        self.db.execute("INSERT INTO rooms VALUES ('blue', NULL)")

    def book(self, name, guest):
        """True if the room was free. Then it's booked."""
        free = self.db.execute(
            "SELECT 1 FROM rooms WHERE name = ? AND guest IS NULL",
            (name,)).fetchone()
        if not free:
            return False
        self.db.execute(
            "UPDATE rooms SET guest = ? WHERE name = ?", (guest, name))
        return True
''',
        checks=['rooms = Rooms()\nrooms.book("blue", "Ana") == True', 'rooms = Rooms()\nrooms.book("blue", "Ana")\nrooms.book("blue", "Ben") == False',
                'rooms = Rooms()\nsorted(at_once(lambda: rooms.book("blue", "Ana"), lambda: rooms.book("blue", "Ben"))) == [False, True]'],
        hint="An `UPDATE` can have a condition of its own. Its `.rowcount` tells you how many rows it has changed.",
        fix=[('        free = self.db.execute(\n            "SELECT 1 FROM rooms WHERE name = ? AND guest IS NULL",\n            (name,)).fetchone()\n'
              '        if not free:\n            return False\n        self.db.execute(\n            "UPDATE rooms SET guest = ? WHERE name = ?", (guest, name))\n        return True\n',
              '        booked = self.db.execute(\n            "UPDATE rooms SET guest = ? WHERE name = ? AND guest IS NULL",\n            (guest, name))\n        return booked.rowcount == 1\n')],
        why="Now the check is part of the change, and the database does both in one step. For the second guest no row fits any more, so `rowcount` is 0.",
    ),
]
