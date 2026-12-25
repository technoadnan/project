import ast


def check(q):
    shared = [n for t in q.trees.values() for n in t.body if isinstance(n, ast.Assign)
              and isinstance(n.value, (ast.Dict, ast.List)) and any(getattr(x, "id", "").isupper() for x in n.targets)
              and any(isinstance(v, (ast.Dict, ast.List)) and not getattr(v, "keys", None) and not getattr(v, "elts", None)
                      for v in getattr(n.value, "values", []))]
    q.rule(not shared, good="No result is built from a shared template, so calls can't affect each other.",
           bad="A dict in the module is still used as a template for results. Build a new one in every call.", cost=2)
    batch = q.fn("assess_batch")
    q.rule("assess" in q.calls(batch), good="A batch uses `assess` for each item, so both follow the same rules.",
           bad="`assess_batch` has its own scoring. Use `assess`.", cost=2)
    q.rule(batch is None or "Exception" not in {ast.unparse(h.type) for h in ast.walk(batch)
                                                if isinstance(h, ast.ExceptHandler) and h.type is not None},
           bad="The batch catches `Exception`, so a bug in the scoring looks like an invalid return.", cost=2)
