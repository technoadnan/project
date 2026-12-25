import ast


def check(q):
    init = q.fn("TransactionList.__init__")
    kept = [n for n in ast.walk(init) if isinstance(n, ast.Assign)] if init else []
    q.rule(len(kept) <= 2, good="The state is the list and the name of the filter. Everything else is worked out from them.",
           bad="The class keeps more than the list and the filter. What can be calculated can also get out of step.", cost=2)
    q.rule("to_item" in q.calls(q.fn("TransactionList.load")), good="`load` uses `to_item`, so every transaction is checked in one place.",
           bad="`load` doesn't use `to_item`, so checks exist twice or not at all.", cost=2)
