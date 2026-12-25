import ast


def check(q):
    q.rule(not any(name.split(".")[0] in ("json", "eval", "ast", "literal_eval") for name in q.calls()),
           bad="The line is read by another parser. That accepts things that aren't allowed here.", cost=4)
    shared = [c.name for tree in q.trees.values() for c in ast.walk(tree) if isinstance(c, ast.ClassDef)
              for n in c.body if isinstance(n, ast.Assign) and isinstance(n.value, (ast.Dict, ast.List, ast.Set))]
    q.rule(not shared, good="Every reader has its own state, so one line can't change another one.",
           bad=f"All objects of `{shared[0] if shared else ''}` share a dict or list of the class.", cost=2)
    broad = [name for name, (_, f) in q.functions().items() for n in ast.walk(f)
             if isinstance(n, ast.ExceptHandler) and (n.type is None or ast.unparse(n.type) in ("Exception", "BaseException"))]
    q.rule(not broad, good="Only the two expected errors are caught, so a bug in the parser still shows up.",
           bad=f"`{broad[0] if broad else ''}` catches every exception, so a bug looks like an invalid line.", cost=3)
