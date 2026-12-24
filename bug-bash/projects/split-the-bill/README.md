# Split the Bill

All amounts are whole **cents** (`int`). Never use floats for money here.

## `apply_tip(subtotal, percent)`

Returns the subtotal plus the tip.

- The tip is `percent` percent of the subtotal, **rounded half up** to a whole cent.
  A tip of 12.5 cents becomes 13, and 14.5 becomes 15.
- `subtotal` and `percent` are integers of 0 or more.

| subtotal | percent | returns |
| --- | --- | --- |
| 1000 | 20 | 1200 |
| 50 | 25 | 63 |

## `split_evenly(total, people)`

Returns a list with one share per person.

- The shares always add up to `total`.
- Leftover cents go one each to the **first** people in the list, so two shares never differ by more than one cent.
- Fewer than one person raises `ValueError`.

| total | people | returns |
| --- | --- | --- |
| 900 | 3 | `[300, 300, 300]` |
| 1000 | 3 | `[334, 333, 333]` |
