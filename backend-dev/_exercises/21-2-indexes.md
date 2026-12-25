---
id: sql-indexes
lesson: 21
title: Index for your queries
level: medium
kind: py
mins: 20
summary: Read EXPLAIN QUERY PLAN, then add the few indexes that turn table scans into lookups.
---
A missing index is the most common performance bug in backends. The database will always find your rows; without an index it reads **every** row to do it. `EXPLAIN QUERY PLAN` tells you which it's doing:

- `SCAN orders`: read the whole table
- `SEARCH orders USING INDEX idx_x (customer_id=?)`: jump straight to the rows
- `USE TEMP B-TREE FOR ORDER BY`: sort the results in a separate step

Three queries in the starter are slow. Write:

1. `plan(conn, sql, params=())` that returns the `detail` strings of `EXPLAIN QUERY PLAN` as a list.
2. `add_indexes(conn)` that creates **at most 3** indexes so that:
   - `RECENT_ORDERS` does no table scan **and** no temp sort (the index delivers rows already in order)
   - `CUSTOMER_BY_EMAIL` searches by index
   - `STALE_PENDING` searches by index

## Hints
- Each row of `EXPLAIN QUERY PLAN` is `(id, parent, notused, detail)`.
- For "filter by A, order by B", a composite index on `(A, B)` serves both: the matching rows sit together, already sorted.
- Column order matters: put the equality column first, the range or sort column second.
- Every index slows down writes and uses disk, hence the limit.

## Starter
```python
import sqlite3

RECENT_ORDERS = "SELECT id, total, created_at FROM orders WHERE customer_id = ? ORDER BY created_at DESC LIMIT 10"
CUSTOMER_BY_EMAIL = "SELECT id, name FROM customers WHERE email = ?"
STALE_PENDING = "SELECT id FROM orders WHERE status = 'pending' AND created_at < ?"


def setup(conn: sqlite3.Connection) -> None:
    conn.executescript("""
        CREATE TABLE customers (id INTEGER PRIMARY KEY, email TEXT NOT NULL, name TEXT NOT NULL);
        CREATE TABLE orders (id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL, status TEXT NOT NULL, total INTEGER NOT NULL, created_at TEXT NOT NULL);
    """)
    conn.executemany("INSERT INTO customers (id, email, name) VALUES (?, ?, ?)",
                     [(i, f"user{i}@example.com", f"User {i}") for i in range(1, 301)])
    statuses = ["pending", "paid", "paid", "shipped", "shipped", "shipped"]
    conn.executemany("INSERT INTO orders (customer_id, status, total, created_at) VALUES (?, ?, ?, ?)",
                     [(i % 300 + 1, statuses[i % 6], (i * 37) % 500, f"2024-{i % 12 + 1:02}-{i % 28 + 1:02}T{i % 24:02}:00") for i in range(3000)])


def plan(conn: sqlite3.Connection, sql: str, params=()) -> list[str]:
    raise NotImplementedError


def add_indexes(conn: sqlite3.Connection) -> None:
    pass
```

## Solution
```python
import sqlite3

RECENT_ORDERS = "SELECT id, total, created_at FROM orders WHERE customer_id = ? ORDER BY created_at DESC LIMIT 10"
CUSTOMER_BY_EMAIL = "SELECT id, name FROM customers WHERE email = ?"
STALE_PENDING = "SELECT id FROM orders WHERE status = 'pending' AND created_at < ?"


def setup(conn: sqlite3.Connection) -> None:
    conn.executescript("""
        CREATE TABLE customers (id INTEGER PRIMARY KEY, email TEXT NOT NULL, name TEXT NOT NULL);
        CREATE TABLE orders (id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL, status TEXT NOT NULL, total INTEGER NOT NULL, created_at TEXT NOT NULL);
    """)
    conn.executemany("INSERT INTO customers (id, email, name) VALUES (?, ?, ?)",
                     [(i, f"user{i}@example.com", f"User {i}") for i in range(1, 301)])
    statuses = ["pending", "paid", "paid", "shipped", "shipped", "shipped"]
    conn.executemany("INSERT INTO orders (customer_id, status, total, created_at) VALUES (?, ?, ?, ?)",
                     [(i % 300 + 1, statuses[i % 6], (i * 37) % 500, f"2024-{i % 12 + 1:02}-{i % 28 + 1:02}T{i % 24:02}:00") for i in range(3000)])


def plan(conn: sqlite3.Connection, sql: str, params=()) -> list[str]:
    return [row[3] for row in conn.execute("EXPLAIN QUERY PLAN " + sql, params)]


def add_indexes(conn: sqlite3.Connection) -> None:
    conn.executescript("""
        CREATE INDEX idx_orders_customer_created ON orders (customer_id, created_at);
        CREATE UNIQUE INDEX idx_customers_email ON customers (email);
        CREATE INDEX idx_orders_status_created ON orders (status, created_at);
    """)
```

## Checks
```python
import re
import sqlite3


def db(m, indexed=True):
    conn = sqlite3.connect(":memory:")
    m.setup(conn)
    if indexed:
        m.add_indexes(conn)
    return conn


def details(conn, sql, params):
    return [row[3] for row in conn.execute("EXPLAIN QUERY PLAN " + sql, params)]


def scans(plan, table):
    return any(re.match(rf"SCAN (TABLE )?{table}\b(?! USING)", d) for d in plan)


def test_plan(m):
    """plan() returns the EXPLAIN QUERY PLAN details"""
    conn = db(m, indexed=False)
    got = m.plan(conn, m.CUSTOMER_BY_EMAIL, ("user7@example.com",))
    assert got == details(conn, m.CUSTOMER_BY_EMAIL, ("user7@example.com",)), f"Got {got}"
    assert scans(got, "customers"), f"Without indexes this query scans the table: {got}"


def test_recent(m):
    """RECENT_ORDERS uses an index and needs no sort step"""
    conn = db(m)
    p = details(conn, m.RECENT_ORDERS, (42,))
    assert not scans(p, "orders"), f"RECENT_ORDERS still scans the whole orders table: {p}"
    assert not any("TEMP B-TREE" in d for d in p), f"RECENT_ORDERS still sorts in a separate step. Index (customer_id, created_at) so rows come out in order: {p}"


def test_email(m):
    """CUSTOMER_BY_EMAIL searches by index"""
    conn = db(m)
    p = details(conn, m.CUSTOMER_BY_EMAIL, ("user7@example.com",))
    assert any(d.startswith("SEARCH") and "INDEX" in d for d in p), f"Expected a SEARCH ... USING INDEX, got {p}"


def test_pending(m):
    """STALE_PENDING searches by index"""
    conn = db(m)
    p = details(conn, m.STALE_PENDING, ("2024-03-01",))
    assert not scans(p, "orders") and any("INDEX" in d for d in p), f"Expected an index search on orders, got {p}"


def test_few_indexes(m):
    """At most 3 indexes"""
    conn = db(m)
    n = conn.execute("SELECT COUNT(*) FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL").fetchone()[0]
    assert 1 <= n <= 3, f"Create at most 3 indexes (you created {n}): each one slows every write"


def test_same_results(m):
    """Indexes don't change the answers"""
    plain, fast = db(m, indexed=False), db(m)
    for sql, params in ((m.RECENT_ORDERS, (42,)), (m.CUSTOMER_BY_EMAIL, ("user7@example.com",)), (m.STALE_PENDING, ("2024-03-01",))):
        a = sorted(plain.execute(sql, params).fetchall())
        b = sorted(fast.execute(sql, params).fetchall())
        assert a == b, f"Results changed for {sql[:40]}..."
```

## Takeaway
Postgres has the same tool: `EXPLAIN ANALYZE` shows `Seq Scan` versus `Index Scan` plus real timings. Index for the queries you actually run (the slow-query log tells you which), equality columns first, and stop when the plan is good.
