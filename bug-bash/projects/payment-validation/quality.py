import ast


def check(q):
    clock = [name for name in q.calls() if name.endswith((".today", ".now", "time.time"))]
    q.rule(not clock, good="The current year is passed in, so the tests still work next year.",
           bad="The form asks the clock for the year. Use the `current_year` it was given.", cost=3)
    change = q.source(q.fn("PaymentForm.change"))
    q.rule("print(" not in q.source() and "logging" not in q.source(),
           good="Nothing writes card numbers or security codes into a log.",
           bad="Card data is printed or logged. It must never leave the form.", cost=3)
    checks = [name for name in ("valid_month", "valid_year", "valid_cvv") if q.fn(name) and "is_digits" not in q.calls(q.fn(name))]
    q.rule(not checks, good="All checks share `is_digits`.",
           bad=f"`{checks[0] if checks else ''}` has its own idea of a digit. Use `is_digits`.", cost=1)
    q.rule("valid_number" not in change or "for " in change or change.count("valid_") <= 5,
           bad="`change` repeats the checks for each field. A loop over the fields does it.", cost=1)
