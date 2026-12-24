# Payment reconciliation

`reconcile.py` finds the invoice that each payment settles.

```python
service = Reconciler(tolerance=50)
service.register([{"id": "INV-7", "amount": "120.00", "due": "2026-03-01"}])
service.pay(["p1,120.00,invoice INV-7, thanks!"], key="night-0412")
# [{"payment": "p1", "invoice": "INV-7", "how": "memo"}]
```

Everything that is wrong with the input raises `Invalid`.

## `to_cents(text)`

- An amount is text like `120` or `19.99`: digits, and at most a dot with exactly two more digits. It becomes whole cents without
  a rounding error. `0`, `-5`, `1e3`, `12.345` and `1,000.00` are invalid.

## `parse_payment(line)`

Returns `{"id": "p1", "amount": 12000, "memo": "invoice INV-7, thanks!"}`. The id and the memo are trimmed, and the id can't be blank.

- A line is `id,amount,memo`, and only the first two commas separate. The memo can contain more of them.

## `clean_invoice(data)`

Returns `{"id", "amount", "due"}` with the amount in cents. An id has 1 to 40 letters, digits and dashes.

- `due` is a real date like `2026-03-01`. `2026-3-1`, `20260301` and `2026-02-30` are invalid.

## `is_named(invoice_id, memo)`

Whether a memo names an invoice.

- An id counts only as a whole word: `INV-12` doesn't name `INV-1`.
- Memos are typed by people, so upper and lower case don't matter.

## `find_invoice(payment, invoices, tolerance)`

Returns the invoice and how it was found, or `(None, None)`.

1. `memo`: the memo names the invoice. The amount can be different, and accounting looks at that later.
2. `exact`: the amount is the same.
3. `close`: the amounts differ by at most `tolerance` cents, in either direction.

- An exact amount comes before one that is only close: `memo`, then `exact`, then `close`, each over all invoices.
- When several invoices fit in one step, the one that is due first wins, and then the id that comes first in the alphabet.

## `Reconciler(tolerance=50)`

**`register(batch)`** registers a list of invoices and returns how many there were.

- A batch of invoices is registered completely or not at all. An id that exists already, or twice in the batch, raises
  `Duplicate`.

**`pay(lines, key)`** matches a list of lines, one after the other. It returns one result per line, in the same order: `payment`,
`invoice` and `how`, with `None` for a payment that fits nothing.

- An invoice is settled at most once, also by two payments in the same batch.
- A batch of payments works completely or not at all: one broken line, and nothing is settled and the key stays free.
- The same key with the same lines returns the first results again and settles nothing.
- The same key with other lines raises `KeyConflict`.
- Results are copies. Changing them doesn't change what a repeated request gets.
- Many requests arrive at once. Looking up the key, matching, settling and saving the results is one step that nobody can get in
  between.

**`open_ids()`** returns the ids of the invoices that aren't settled, sorted.

## Files

| file | |
| --- | --- |
| `reconcile.py` | your work goes here |
| `server.py` | the HTTP adapter for accounting and the bank job (locked) |
| `test_reconcile.py` | a few public tests (locked) |
| `test_client.py` | a scratch script, change it freely |
