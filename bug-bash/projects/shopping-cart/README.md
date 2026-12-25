# Cart

`cart.py` holds the cart of one customer. The page calls it and shows the snapshots.

```python
cart = Cart(CATALOGUE)
cart.add("tee", "M")
cart.add("tee", "M", 2)
cart.update("tee", "M", 1)
cart.snapshot()
```

A product of the catalogue looks like this:

```python
{"id": "tee", "name": "T-shirt", "price_cents": 1999, "sizes": ["S", "M", "L"]}
```

## `check_quantity(quantity, lowest)`

Returns the quantity.

- A quantity is a whole number up to 99. `add` needs at least 1, `update` also takes 0. Anything else raises `Invalid`.

## `Cart(catalogue)`

**`_product(product_id, size)`** returns the product of the catalogue.

- An unknown product, or a size that the product doesn't have, raises `NotFound`.

**`add(product_id, size, quantity=1)`**

- A line is one product in one size. The same product in another size is a line of its own.
- Adding something that is in the cart already raises the quantity of its line, and the line keeps its place. A new line goes to the
  end.
- The limit counts for the whole line. An `add` that would take it over 99 raises `Invalid`, and the line stays as it was.

**`update(product_id, size, quantity)`** sets the quantity of a line.

- `update` works only for a line that is in the cart. Otherwise it raises `NotFound`, also for a quantity of 0.
- Another quantity doesn't move the line.
- A quantity of 0 removes the line. If the product is added again, it is a new line at the end.

**`snapshot()`** returns everything that the page shows. The products are in the order of the catalogue, and the lines in the order in
which they came into the cart.

```python
{"products": [{"id": "tee", "name": "T-shirt", "price_cents": 1999, "sizes": ["S", "M", "L"], "in_cart": 3}, ...],
 "lines": [{"product": "tee", "name": "T-shirt", "size": "M", "quantity": 3, "total_cents": 5997}],
 "pieces": 3,
 "total_cents": 5997}
```

- Totals are exact whole cents, however large they get.
- `in_cart` is the number of pieces of a product in the cart, in all sizes together.
- A snapshot is independent: whoever changes one changes nothing else, not even the lists of sizes in it.

## Files

| file | |
| --- | --- |
| `cart.py` | your work goes here |
| `catalogue.py` | the products of the shop (locked) |
| `page.py` | turns a snapshot into the page (locked) |
| `server.py` | the HTTP part (locked) |
| `test_cart.py` | a few public tests (locked) |
| `test_client.py` | shows the page after a few steps, change it freely |
