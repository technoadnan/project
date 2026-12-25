# Transactions

`transactions.py` holds the transactions of an account and decides which of them the page shows.

```python
history = TransactionList()
history.load([{"id": "t1", "kind": "credit", "location": "Blue Door, Oslo", "amount": "€1,250.00", "date": "4 Mar"}, ...])
history.show("credit")
history.snapshot()
```

## `to_item(transaction)`

Turns a transaction into an item for the page.

- An item has `id`, `kind`, `location`, `amount` and `date`, and nothing else. A transaction can have more fields, such as notes of the
  bank, and those must not reach the page.
- Texts are copied exactly as they are, with all spaces and characters.
- All five fields must be strings, and `kind` is `credit` or `debit`. Anything else raises `InvalidTransaction`.

## `TransactionList()`

It starts with an empty list and the filter `all`.

**`load(transactions)`** takes a new list.

- A new list replaces the old one completely. Nothing of the old one is left.
- Every transaction is shown, in the order of the list, also when two look the same or have the same id.
- One invalid transaction, and the old list stays as it was.
- The filter stays as it is when a new list arrives.

**`show(name)`** switches the filter.

- The filters are `all`, `credit` and `debit`. Another name raises `UnknownFilter`, and the filter stays as it was.
- A filter only hides. With the next one, everything that matches it is there again.

**`snapshot()`** returns what the page shows.

```python
{"items": [{"id": "t1", "kind": "credit", "location": "Blue Door, Oslo", "amount": "€1,250.00", "date": "4 Mar"}],
 "filters": [{"name": "all", "count": 3, "active": False},
             {"name": "credit", "count": 1, "active": True},
             {"name": "debit", "count": 2, "active": False}],
 "message": None}
```

- `filters` has the three filters with their number of transactions. It counts the whole list, whichever filter is on. Exactly one of
  them is active.
- `message` is `None` if something is shown. An empty list says `No transactions yet.` If only the filter finds nothing, it says
  `No credits.` or `No debits.`
- A snapshot belongs to the caller: changing it doesn't change the list or another snapshot.

## Files

| file | |
| --- | --- |
| `transactions.py` | your work goes here |
| `page.py` | turns a snapshot into the page (locked) |
| `server.py` | the HTTP part (locked) |
| `test_transactions.py` | a few public tests (locked) |
| `test_client.py` | shows the page with each filter, change it freely |
