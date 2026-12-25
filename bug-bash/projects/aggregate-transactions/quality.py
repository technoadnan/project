import ast


def check(q):
    q.rule(not q.has_float(), good="All amounts are whole cents, from the first line to the last.",
           bad="There are floats in the calculation. Use `//` with whole numbers.", cost=3)
    q.rule("requested" in q.calls(q.fn("divide")), good="`divide` leaves the percentages to `requested`.",
           bad="`divide` works out percentages itself, although there is `requested` for that.", cost=2)
    q.rule("divide" in q.calls(q.fn("payout_rows")) and "aggregate" in q.calls(q.fn("payout_rows")),
           good="`payout_rows` only connects the other functions.",
           bad="`payout_rows` doesn't use `aggregate` and `divide`.", cost=2)
    sorts = [name for name in ("aggregate", "payout_rows") if q.uses("groupby", q.fn(name))]
    q.rule(not sorts, bad="`itertools.groupby` only joins neighbours. A dict doesn't need sorted input.", cost=1)
