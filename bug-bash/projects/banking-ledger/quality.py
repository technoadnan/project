import ast


def check(q):
    names = ("create_account", "deposit", "transfer", "schedule", "cancel", "top_spenders", "merge", "balance_at")
    missing = [name for name in names if q.fn(f"Ledger.{name}") and "self.run_due" not in q.calls(q.fn(f"Ledger.{name}"))]
    q.rule(not missing, good="Every method starts with `run_due`, so there is one place that knows how to catch up.",
           bad=f"`{missing[0] if missing else ''}` doesn't call `run_due`, so it works with an old state.", cost=2)
    q.rule(not q.has_float(), bad="A float gets into the amounts. Keep whole cents.", cost=2)
    direct = [n for t in q.trees.values() for n in ast.walk(t) if isinstance(n, (ast.AugAssign, ast.Assign))
              and any(ast.unparse(x).endswith(".balance") for x in ([n.target] if isinstance(n, ast.AugAssign) else n.targets))]
    q.rule(len(direct) <= 1, good="Balances change only through `Account.change`, so the history is always complete.",
           bad="A balance is changed without `Account.change`, so the history misses it.", cost=2)
