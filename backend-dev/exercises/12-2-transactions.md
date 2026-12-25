---
id: sql-transactions
lesson: 12
title: All or nothing with transactions
level: medium
kind: py
mins: 20
summary: Make a money transfer atomic, so a failure halfway leaves no trace.
---
A transfer is several writes: take money from one account, add it to another, record it in a ledger. If the process fails between them, money vanishes. A **transaction** groups the writes so they all happen or none do.

The starter does the writes one by one and commits after each. Rewrite `transfer(conn, from_id, to_id, amount)` so it is atomic:

- `amount` must be positive, else `ValueError`
- the sender must exist and have enough money, else `InsufficientFunds` (a missing sender counts too)
- the receiver must exist, else `AccountNotFound`, and the sender's debit must be **undone**
- on success both balances change and one row goes into `ledger`

Every failure leaves balances **and** the ledger exactly as they were.

## Hints
- `with conn:` opens a transaction that commits when the block ends normally and rolls back if it raises.
- `cur.rowcount` tells you how many rows an `UPDATE` touched: `0` means the account doesn't exist.
- A guarded update does check-and-write in one statement: `UPDATE accounts SET balance = balance - ? WHERE id = ? AND balance >= ?`.

## Starter
```python
import sqlite3


class InsufficientFunds(Exception):
    pass


class AccountNotFound(Exception):
    pass


def setup(conn: sqlite3.Connection) -> None:
    conn.executescript("""
        CREATE TABLE accounts (id INTEGER PRIMARY KEY, owner TEXT NOT NULL, balance INTEGER NOT NULL CHECK (balance >= 0));
        CREATE TABLE ledger (id INTEGER PRIMARY KEY, from_id INTEGER, to_id INTEGER, amount INTEGER NOT NULL);
        INSERT INTO accounts (id, owner, balance) VALUES (1, 'ada', 1000), (2, 'bob', 50);
    """)
    conn.commit()


def transfer(conn: sqlite3.Connection, from_id: int, to_id: int, amount: int) -> None:
    conn.execute("UPDATE accounts SET balance = balance - ? WHERE id = ?", (amount, from_id))
    conn.commit()
    cur = conn.execute("UPDATE accounts SET balance = balance + ? WHERE id = ?", (amount, to_id))
    if cur.rowcount == 0:
        raise AccountNotFound(to_id)
    conn.execute("INSERT INTO ledger (from_id, to_id, amount) VALUES (?, ?, ?)", (from_id, to_id, amount))
    conn.commit()
```

## Solution
```python
import sqlite3


class InsufficientFunds(Exception):
    pass


class AccountNotFound(Exception):
    pass


def setup(conn: sqlite3.Connection) -> None:
    conn.executescript("""
        CREATE TABLE accounts (id INTEGER PRIMARY KEY, owner TEXT NOT NULL, balance INTEGER NOT NULL CHECK (balance >= 0));
        CREATE TABLE ledger (id INTEGER PRIMARY KEY, from_id INTEGER, to_id INTEGER, amount INTEGER NOT NULL);
        INSERT INTO accounts (id, owner, balance) VALUES (1, 'ada', 1000), (2, 'bob', 50);
    """)
    conn.commit()


def transfer(conn: sqlite3.Connection, from_id: int, to_id: int, amount: int) -> None:
    if amount <= 0:
        raise ValueError("amount must be positive")
    with conn:  # one transaction: commit at the end, roll back on any exception
        debit = conn.execute(
            "UPDATE accounts SET balance = balance - ? WHERE id = ? AND balance >= ?",
            (amount, from_id, amount),
        )
        if debit.rowcount == 0:
            raise InsufficientFunds(f"Account {from_id} can't send {amount}")
        credit = conn.execute("UPDATE accounts SET balance = balance + ? WHERE id = ?", (amount, to_id))
        if credit.rowcount == 0:
            raise AccountNotFound(to_id)
        conn.execute("INSERT INTO ledger (from_id, to_id, amount) VALUES (?, ?, ?)", (from_id, to_id, amount))
```

## Checks
```python
import sqlite3


def db(m):
    conn = sqlite3.connect(":memory:")
    m.setup(conn)
    return conn


def state(conn):
    balances = dict(conn.execute("SELECT id, balance FROM accounts"))
    ledger = conn.execute("SELECT from_id, to_id, amount FROM ledger").fetchall()
    return balances, ledger


def test_success(m):
    """A transfer moves money and writes one ledger row"""
    conn = db(m)
    m.transfer(conn, 1, 2, 300)
    balances, ledger = state(conn)
    assert balances == {1: 700, 2: 350}, f"Expected {{1: 700, 2: 350}}, got {balances}"
    assert ledger == [(1, 2, 300)], f"Expected one ledger row (1, 2, 300), got {ledger}"


def test_committed(m):
    """A successful transfer is committed"""
    conn = db(m)
    m.transfer(conn, 1, 2, 100)
    conn.rollback()
    assert state(conn)[0] == {1: 900, 2: 150}, "The transfer should be committed: a later rollback must not undo it"


def test_missing_receiver(m):
    """A missing receiver rolls back the debit"""
    conn = db(m)
    raises(m.AccountNotFound, m.transfer, conn, 1, 99, 300)
    balances, ledger = state(conn)
    assert balances == {1: 1000, 2: 50}, f"The sender's money must come back when the receiver doesn't exist, got {balances}"
    assert ledger == [], "No ledger row for a failed transfer"


def test_insufficient(m):
    """Not enough money changes nothing"""
    conn = db(m)
    raises(m.InsufficientFunds, m.transfer, conn, 2, 1, 51)
    raises(m.InsufficientFunds, m.transfer, conn, 42, 1, 10)
    assert state(conn) == ({1: 1000, 2: 50}, []), f"Failed transfers must not change anything, got {state(conn)}"


def test_amount(m):
    """Zero or negative amounts are rejected"""
    conn = db(m)
    raises(ValueError, m.transfer, conn, 1, 2, 0)
    raises(ValueError, m.transfer, conn, 1, 2, -500)
    assert state(conn) == ({1: 1000, 2: 50}, []), "A negative transfer must not move money backwards"


def test_sequence(m):
    """A failure in the middle of a series leaves earlier transfers intact"""
    conn = db(m)
    m.transfer(conn, 1, 2, 100)
    try:
        m.transfer(conn, 1, 77, 100)
    except m.AccountNotFound:
        pass
    m.transfer(conn, 2, 1, 25)
    assert state(conn) == ({1: 925, 2: 125}, [(1, 2, 100), (2, 1, 25)]), f"Got {state(conn)}"
```

## Takeaway
In Postgres the same shape is `BEGIN … COMMIT` and your driver's `with conn.transaction():`. The guarded `UPDATE … WHERE balance >= ?` matters too: a separate `SELECT` then `UPDATE` leaves a gap where two concurrent transfers can both see enough money.
