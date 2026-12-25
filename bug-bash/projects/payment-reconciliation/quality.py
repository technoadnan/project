import ast


def check(q):
    q.rule(not q.has_float(), good="Money is whole cents from the first line on, and no float gets near it.",
           bad="A float gets into the amounts. `int(float(\"19.99\") * 100)` is 1998.", cost=3)
    pay = q.fn("Reconciler.pay")
    q.rule("find_invoice" in q.calls(pay) and "parse_payment" in q.source(pay),
           good="`pay` uses `parse_payment` and `find_invoice`, so matching can be tested without a service.",
           bad="`pay` has its own matching. Use `find_invoice`, which can be tested alone.", cost=2)
    q.rule(q.locks(pay) and q.locks(q.fn("Reconciler.register")),
           bad="`pay` or `register` works without the lock.", cost=2)
    named = q.fn("is_named")
    q.rule(named is None or "re.search" not in q.source(named) or "escape" in q.source(named),
           bad="The id goes into a regular expression without `re.escape`.", cost=1)
