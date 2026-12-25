# Rates

`rates.py` knows exchange rates and finds routes from one currency to another.

```python
book = RateBook()
book.load(["EUR/USD 1.10", "USD/JPY 150", "EUR/JPY 160"])     # 3
book.direct("EUR", "JPY")          # 160.0
book.short_routes("EUR", "JPY")    # [{"path": ["EUR", "JPY"], "rate": 160.0}, {"path": ["EUR", "USD", "JPY"], "rate": 165.0}]
book.best("EUR", "JPY")            # {"path": ["EUR", "USD", "JPY"], "rate": 165.0}
```

The rate of a route is the product of its rates.

## `parse_rate(line)`

Returns `(source, target, rate)`, or raises `InvalidRate`. A line is the pair, one space, and the rate.

- A currency has three capital letters from A to Z. A rate from a currency to itself is invalid.
- A rate is written with digits and at most one dot, like `1`, `0.92` or `151.3`, and it is above 0. `float` would also take `nan`,
  `inf`, `1e3`, `-2` and `1_000`.

## `RateBook`

**`load(lines)`** registers a batch and returns the number of rates in it.

- A batch is registered completely or not at all. One invalid line raises `InvalidRate`, and all rates stay as they were.
- The same pair twice in one batch is invalid. A pair of an older batch is replaced.

**`direct(source, target)`** returns the rate of the pair, or raises `NoRoute`.

- Rates work in one direction. A rate for EUR/USD says nothing about USD/EUR.
- All queries look at the currencies first. One that never appeared in a rate raises `UnknownCurrency`, the source before the target.
  Only then can it be `NoRoute`.

**`short_routes(source, target)`** returns all routes over at most one other currency, or raises `NoRoute`.

- The direct route belongs to the short routes, if there is one.
- They are sorted by rate, the lowest first. With equal rates, the path that comes first in the alphabet is first.
- Results belong to the caller. Changing a path in a result doesn't change what the next call returns.

**`best(source, target)`** returns the route with the highest rate, or raises `NoRoute`.

- The best route can be of any length, but it never visits a currency twice.
- Rates that differ from the highest one by less than one part in a billion count as equal. Among those, the route with the fewest
  steps wins, then the one that comes first in the alphabet.

## Files

| file | |
| --- | --- |
| `rates.py` | your work goes here |
| `data/morning.txt` | the rates of one morning |
| `server.py` | an HTTP API for the queries (locked) |
| `test_rates.py` | a few public tests (locked) |
| `test_client.py` | asks for a few routes, change it freely |
