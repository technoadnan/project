# Accounts

`accounts.py` keeps accounts and payments in a SQLite file.

```python
store = AccountStore("bank.db")
store.create("Ada")          # {"id": 1, "name": "Ada", "balance": 0}
store.pay(1, 2500)           # {"id": 1, "account_id": 1, "amount": 2500}
store.pay(1, -1000)          # {"id": 2, "account_id": 1, "amount": -1000}
store.get(1)                 # {"id": 1, "name": "Ada", "balance": 1500}
```

The tables are in `schema.sql`.

## `connection(path)`

Opens the database for one call, to be used with `with`.

- What a call has written is stored when it returns, also for the next process. After an error, everything the call did is undone.
- The connection is closed at the end of the call, also after an error. `with` on a SQLite connection commits, but it doesn't close.

## Checks

**`clean_name(name)`** returns the name.

- A name is a string. It is trimmed, and then it has 1 to 80 characters. Anything else raises `Invalid`.

**`clean_amount(amount)`** returns the amount.

- An amount is a whole number of cents between -1,000,000,000,000 and 1,000,000,000,000, but not 0. SQLite would also store `1.5`,
  `"12"` and `True`. Anything else raises `Invalid`.

**`clean_id(account_id)`** returns the id.

- The id of an account is a whole number from 1. Anything else can't exist, so it raises `NotFound`: `"1"`, `True` and `2**70` too.

## `AccountStore(path)`

**`create(name)`** creates an account and returns it, with its balance of 0.

- Ids come from the database. They go on after a restart, and an id is never used twice.
- Two accounts can have the same name.

**`get(account_id)`** returns the account with its balance, the sum of its payments. If it doesn't exist, it raises `NotFound`.

- An account without payments has a balance of 0. In SQL, the sum of nothing is `NULL`.
- The balance is read from the database for every call. Another process may have added payments, and two files have nothing in common.

**`pay(account_id, amount)`** records a payment and returns it.

- A payment for an account that doesn't exist raises `NotFound`, and nothing is stored. By default, SQLite doesn't check `REFERENCES`.
- A refused payment doesn't use up an id: the next one gets the next number.

## Files

| file | |
| --- | --- |
| `accounts.py` | your work goes here |
| `schema.sql` | the two tables (locked) |
| `server.py` | the HTTP API (locked) |
| `test_accounts.py` | a few public tests (locked) |
| `test_client.py` | creates accounts and restarts, change it freely |
