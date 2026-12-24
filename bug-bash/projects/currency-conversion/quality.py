import ast


def check(q):
    best = q.fn("RateBook.best")
    equal = [n for name in ("best", "short_routes") if q.fn(f"RateBook.{name}") for n in ast.walk(q.fn(f"RateBook.{name}"))
             if isinstance(n, ast.Compare) and isinstance(n.ops[0], (ast.Eq, ast.NotEq)) and "rate" in ast.unparse(n)]
    q.rule(not equal, bad="Two calculated rates are compared with `==`. Floats need a tolerance.", cost=2)
    q.rule(best is None or "permutations" not in q.source(best),
           good="The search follows the rates that exist and doesn't try every order of all currencies.",
           bad="Trying every order of all currencies takes millions of steps. Follow the rates that exist.", cost=2)
    load = q.fn("RateBook.load")
    q.rule("parse_rate" in q.calls(load), good="`load` leaves the format to `parse_rate`.",
           bad="`load` reads lines itself. Use `parse_rate`, which can be tested alone.", cost=1)
