# Payment form

`form.py` holds the state of a payment form and checks its fields. The page tells it what the customer does and shows the snapshot.

```python
form = PaymentForm(current_year=2027)
form.change("month", "13")    # the customer types
form.blur("month")            # the customer leaves the field
form.snapshot()["fields"]["month"]
# {"value": "13", "valid": False, "touched": True, "error": "Enter the month with two digits, like 04."}
```

## Checks

Each check takes a text and returns `True` or `False`.

**`is_digits(text, count)`**: the text has exactly `count` digits and nothing else.

- A digit is one of the characters 0 to 9. `str.isdigit` also accepts others, like `²` and `４`.

**`valid_number(text)`**

- A number has 16 digits. One that starts with 34 or 37 has 15.
- People type the number in groups, so single spaces between digits are fine. Spaces at the beginning or the end, two in a row, and
  hyphens aren't.
- The last digit is a check digit. From the right, every second digit is doubled, all digits of the results are added up, and the sum
  has to be a multiple of 10. This is the Luhn algorithm.

```
number    4  2  4  2  4  2  4  2  4  2  4  2  4  2  4  2
doubled   8  2  8  2  8  2  8  2  8  2  8  2  8  2  8  2      sum 80, valid
```

A result like 14 counts as 1 + 4.

**`valid_name(text)`**

- A name has letters of any alphabet, and it can have spaces, hyphens, apostrophes and dots. At least two letters are needed.

**`valid_month(text)`**

- A month has two digits, from `01` to `12`. `4` and `004` are invalid.

**`valid_year(text, current_year)`**

- A year has four digits. It is the current year at the earliest, and ten years later at the latest.

**`valid_cvv(text, number)`**

- The security code has three digits. For a card number that starts with 34 or 37 it has four.

## `PaymentForm(current_year)`

The fields are `number`, `name`, `month`, `year` and `cvv`. Another name raises `UnknownField`. `blur(field)` is written already: it marks
a field as touched.

**`change(field, value)`**

- The value is stored exactly as it was typed, with all its spaces.
- Every change checks all fields again, because the security code depends on the card number.
- Only `blur` marks a field as touched. Typing doesn't.

**`reset()`**

- `reset` makes the form like new: no values, nothing valid, nothing touched.

**`can_submit()`**

- The form can be sent only when all five fields are valid and touched.

**`snapshot()`** returns `{"fields": {...}, "can_submit": ...}`, with `value`, `valid`, `touched` and `error` for each field.

- A message appears only for a field that is touched and not valid. Until then `error` is `None`. The texts are in `MESSAGES`.
- A snapshot is independent of the form and of other snapshots.

## Files

| file | |
| --- | --- |
| `form.py` | your work goes here |
| `page.py` | turns a snapshot into the page (locked) |
| `server.py` | the HTTP part (locked) |
| `test_form.py` | a few public tests (locked) |
| `test_client.py` | fills in the form, change it freely |
