-- Locked: the grader uses its own copy.
CREATE TABLE customers (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    region TEXT NOT NULL
);

CREATE TABLE items (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE
);

CREATE TABLE sales (
    id INTEGER PRIMARY KEY,
    customer_id INTEGER NOT NULL REFERENCES customers (id),
    item_id INTEGER NOT NULL REFERENCES items (id),
    quantity INTEGER NOT NULL,
    unit_cents INTEGER NOT NULL, -- the price of one piece
    status TEXT NOT NULL,        -- open, paid, shipped or cancelled
    sold_at TEXT NOT NULL        -- like 2027-03-31 17:45:10
);

CREATE INDEX sales_by_time ON sales (sold_at);
