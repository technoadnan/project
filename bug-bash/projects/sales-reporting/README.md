# Sales report

`report.py` calculates a report for a range of days.

```python
sales_report(db, {"from": "2027-03-01", "to": "2027-03-31", "top": 2, "region": "north"})
```

```python
{"totals": {"customers": 14, "quantity": 96, "cents": 481200},
 "customers_by_quantity": [{"id": 7, "name": "Ada", "quantity": 21}, {"id": 3, "name": "Bob", "quantity": 12}],
 "customers_by_spend": [{"id": 3, "name": "Bob", "cents": 99000}, {"id": 7, "name": "Ada", "cents": 58800}],
 "items_by_quantity": [{"id": 2, "name": "lamp", "quantity": 40}, {"id": 5, "name": "chair", "quantity": 31}]}
```

`db` is an open SQLite connection to the tables in `schema.sql`. What a customer has spent on a sale is `quantity * unit_cents`.

## The request

| field | |
| --- | --- |
| `from`, `to` | first and last day, required |
| `top` | how many entries a ranking has |
| `status`, `region`, `item` | optional filters. All that are given must match |

Every mistake raises `Invalid`, before the database is asked.

**`clean_date(text)`** returns the text.

- A day has the form `2027-03-04`, because the database compares texts. `date.fromisoformat` also accepts `20270304` and
  `2027-W09-4`.

**`clean_request(request)`** returns a dict with all six fields.

- A field that doesn't exist raises `Invalid`. Otherwise a typo like `regoin` gives the numbers of all regions, and nobody notices.
- The range doesn't end before it starts. Both can be the same day.
- `top` is a whole number from 1 to 100, and 10 if it is missing. For SQLite, `LIMIT -1` means everything.
- `status` is `open`, `paid`, `shipped` or `cancelled`. Another one raises `Invalid`, instead of giving an empty report.
- A filter that is missing or `None` doesn't filter. `region` and `item` are texts, and an empty text is a mistake.

## The queries

**`conditions(query)`** returns the `WHERE` part as SQL, and the values for it. `query` is the result of `clean_request`.

- Both days belong to the range, and the last one until midnight. `sold_at` has a time: `2027-03-31 17:45:10` is greater than
  `2027-03-31`.
- Values from the request reach the database only through placeholders. An item can be called `Jack's lamp`, and somebody will try
  `' OR 1=1 --`.

**`totals(db, query)`** returns the number of customers, the quantity and the cents of all matching sales.

- A customer with several sales counts once.
- Without any sales all totals are 0. In SQL, the sum of nothing is `NULL`.

**`ranking(db, query, who, value)`** returns the best `customers` or `items` by `quantity` or `cents`, the greatest first.

- Two customers can have the same name. They are two entries.
- Equal values are sorted by name, and equal names by id. So a report looks the same every time.
- The database sorts and cuts. A whole report fetches at most `3 * top + 1` rows.

**`sales_report(db, request)`** returns the whole report.

- All numbers belong to the same moment. A sale that arrives in the middle is in all of them or in none, so the queries run in one
  transaction. Afterwards no transaction is open.

## Files

| file | |
| --- | --- |
| `report.py` | your work goes here |
| `schema.sql` | the tables and an index (locked) |
| `sample.py` | fills a database with sales (locked) |
| `server.py` | the HTTP part (locked) |
| `test_report.py` | a few public tests (locked) |
| `test_client.py` | prints a report, change it freely |
