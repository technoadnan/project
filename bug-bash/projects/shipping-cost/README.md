# Shipping costs

`tariffs.py` reads the tariffs of a carrier and calculates what an order costs. All amounts are in cents.

A batch of tariffs is a text with one tier per line: country, product, units, kind and cents.

```
# country  product  units  kind   cents
DE         lamp     1-2    fixed   1000
DE         lamp     3-10   each     300
DE         lamp     11-*   each     200
```

All lines with the same country and product are one schedule. With this one, 12 lamps cost 1000 for the first two, 8 times 300 for the
next ones and 2 times 200 for the rest: 3800.

```python
tariffs = Tariffs()
tariffs.load(text)
tariffs.quote("DE", [("lamp", 12)])
# {"lines": [{"product": "lamp", "quantity": 12, "cents": 3800}], "total": 3800}
```

## Reading a batch

Mistakes raise `BadBatch`.

**`whole_number(text)`** returns the number.

- A number has 1 to 18 digits from 0 to 9. `int` also accepts `-5`, `+5` and `1_000`.

**`parse_line(line)`** returns a `Tier`. `last` is `None` for a range like `11-*`.

- A line has exactly five columns, separated by spaces, and the kind is `each` or `fixed`.
- A range starts with 1 or more, and it doesn't end before it starts: `0-5` and `9-3` are mistakes.

**`check_schedule(tiers)`** takes the tiers of one schedule and returns them in the order of their units.

- The lines of a schedule can come in any order.
- It starts with unit 1, and its last tier has no end, so there is a price for every quantity.
- Each tier starts right after the one before it. A gap is a mistake, and an overlap too.

**`Tariffs.load(text)`** takes a batch. Lines are checked first, from top to bottom, and then the schedules.

- Empty lines and lines that start with `#` are skipped, but they count. `BadBatch.line` is the number that an editor shows. If the
  schedule is the problem and not a single line, it is `None`.
- One mistake anywhere, and nothing of the batch is used.
- A batch replaces the schedules that it mentions, completely. All others stay as they are.

## Costs

**`merge_items(items)`** takes pairs of product and quantity, and returns such pairs.

- A product that is in an order twice counts once, with the sum of its quantities, at its first place.
- A quantity is a whole number of at least 1. `True`, `2.0` and `"2"` aren't. Those raise `BadOrder`.

**`tier_cost(tiers, quantity)`** returns the cents for one product.

- The units fill the tiers from the first one on, and each unit costs what its own tier says.
- A `fixed` tier costs its cents once, as soon as one unit is in it, however many there are.

**`Tariffs.quote(country, items)`** returns the lines and the total.

- If several things are wrong, the first of these is reported: `BadOrder`, `UnknownCountry`, `UnknownProduct`, `TooLarge`.
- A total is at most `MAX_TOTAL`, because the database has 64 bits for it. One cent more raises `TooLarge`.

## Files

| file | |
| --- | --- |
| `tariffs.py` | your work goes here |
| `data/tariffs.txt` | an example of a batch |
| `server.py` | the HTTP API (locked) |
| `test_tariffs.py` | a few public tests (locked) |
| `test_client.py` | loads the example and asks for costs, change it freely |
