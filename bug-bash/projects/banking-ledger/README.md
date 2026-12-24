# Ledger

`ledger.py` keeps accounts and scheduled payments in memory.

```python
ledger = Ledger()
ledger.create_account(1, "ada")
ledger.create_account(1, "bob")
ledger.deposit(2, "ada", 500)                    # 500
payment = ledger.schedule(3, "ada", 200, delay=10)
ledger.transfer(5, [("ada", "bob", 100)])
ledger.deposit(20, "bob", 50)                    # 150, and the payment of 200 was carried out at 13
ledger.balance_at(21, "ada", 12)                 # 400
```

## In general

- An amount is a whole number of cents, at least 1. Everything else raises `InvalidAmount`, also `True` and `1.5`.
- An account that doesn't exist raises `UnknownAccount`.
- Every method takes `now` first. Time never goes back. A `now` before that of the last call raises `InvalidTime`, and nothing
  changes.
- A call that raises changes nothing itself. Payments that were due before it are carried out all the same.

## `run_due(now)`

Carries out scheduled payments. Nothing runs in the background, so the next call has to catch up.

- Every method carries out the payments that are due before it does anything else. Questions do it too.
- A payment that is due exactly now is carried out before the call.
- Payments run in the order of their due time. Those due at the same time run in the order in which they were scheduled.
- A scheduled payment counts at its due time, even when the next call comes much later.
- A payment without enough money at its due time is skipped for good.

## Accounts and money

**`create_account(now, name)`** opens an account with a balance of 0. A name that was used before raises `Duplicate`.

**`deposit(now, name, amount)`** returns the new balance.

**`transfer(now, transfers)`** takes a list of `(source, target, amount)`.

- The transfers of a batch run one after the other and count completely or not at all: if one fails, no balance, no spending and
  no history changes. Money that arrives in one transfer can be sent on in the next.
- Not enough money raises `NotEnoughMoney`. A transfer from an account to itself raises `InvalidTransfer`.

**`schedule(now, name, amount, delay)`** plans a payment for `now + delay` and returns its id: `p1`, `p2` and so on. `delay` is
at least 1.

**`cancel(now, payment_id)`** cancels it. A payment that was carried out, skipped or cancelled raises `UnknownPayment`.

## `top_spenders(now, count)`

Returns up to `count` pairs of name and spending.

- Spending is all money that left an account: transfers, and scheduled payments that were carried out.
- The highest spending comes first. Accounts with the same spending are sorted by name.

## `merge(now, name, other)`

Merges `other` into `name`. An account can't be merged with itself: `InvalidTransfer`.

- The balance, the spending and the scheduled payments of the other account all move along.
- For a time before the merge, both accounts still answer with their own balance. From the merge on, the other account is
  unknown.

## `balance_at(now, name, at)`

Returns the balance an account had at an earlier time. An `at` after `now` raises `InvalidTime`.

- The answer includes everything that happened up to and including `at`.
- For a time before the account was opened it raises `UnknownAccount`.

## Files

| file | |
| --- | --- |
| `ledger.py` | your work goes here |
| `server.py` | an HTTP API that adds the time (locked) |
| `test_ledger.py` | a few public tests (locked) |
| `test_client.py` | a scratch script, change it freely |
