# Payouts

`payouts.py` turns card payments into payouts. All amounts are whole cents.

- A **transaction** is one payment of a customer, or a refund.
- A **receivable** is what a merchant gets for one type of card on one payout date: the sum of many transactions.
- A **contract** promises a part of a receivable to a lender.

The types are in `models.py`:

```python
Transaction(id="t1", customer="c1", merchant="m1", card="visa", date="2027-03-05", amount=1500)
Receivable(merchant="m1", card="visa", date="2027-03-05", amount=4999)
Contract(id="k1", merchant="m1", card="visa", date="2027-03-05", kind="fixed", value=1000)      # 1000 cents
Contract(id="k2", merchant="m1", card="visa", date="2027-03-05", kind="percent", value=1250)    # 12.5%
Row(to="k1", merchant="m1", card="visa", date="2027-03-05", amount=1000)
```

With these two contracts, a receivable of 4999 becomes three rows: 1000 to `k1`, 624 to `k2`, and 3375 to `m1`.

## `aggregate(transactions)`

Returns a list of receivables.

- All transactions with the same merchant, card type and payout date are one receivable. Its amount is their sum.
- Receivables come in the order in which their first transaction appears in the input.
- Refunds are negative transactions. A receivable that adds up to 0 is a receivable too.

## `requested(contract, amount)`

Returns what a contract asks for when a receivable has this amount. For a `fixed` contract, that is its value.

- A percentage is given in hundredths of a percent: 1250 is 12.5%. The result is rounded down to a whole cent.
- It is calculated with whole numbers only. Floats lose cents when amounts are large.

## `divide(receivable, contracts)`

Returns the rows of one receivable. `contracts` are the contracts for this receivable.

- Contracts are served in the order of the input, and each gets at most what is left.
- A percentage always means the original amount of the receivable, not what earlier contracts have left.
- A contract that gets nothing has no row.
- The last row of each receivable is the merchant's, with what is left, even if that is 0. Its `to` is the merchant.
- If a receivable is below 0, no contract gets anything, and the whole amount is the merchant's.

## `payout_rows(transactions, contracts)`

Returns the rows of all receivables, one receivable after the other.

- A contract is for exactly one receivable: merchant, card type and payout date have to match. If there is no such receivable, the
  contract is ignored.
- `contracts` can be an iterator that is read only once, and very long. So the contracts are sorted into a dict first, in a single pass.

## Files

| file | |
| --- | --- |
| `payouts.py` | your work goes here |
| `models.py` | the types (locked) |
| `csv_files.py` | reads and writes CSV (locked) |
| `data/` | two examples of input |
| `server.py` | the HTTP part (locked) |
| `test_payouts.py` | a few public tests (locked) |
| `test_client.py` | runs the examples, change it freely |
