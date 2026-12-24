import ast


def check(q):
    source = q.source()
    outside = [n for name, (_, f) in q.functions().items() if name != "key" for n in ast.walk(f)
               if isinstance(n, ast.Call) and isinstance(n.func, ast.Attribute) and n.func.attr in ("lower", "casefold", "upper")]
    q.rule(not outside, good="Names are compared through `key` everywhere, so no method has its own idea of a name.",
           bad="A method changes the case of a name itself. Use `key` everywhere.", cost=2)
    add = q.fn("FollowService.add_movie")
    locks = sum("lock" in ast.unparse(i.context_expr).lower() for n in ast.walk(add) if isinstance(n, ast.With) for i in n.items) if add else 0
    q.rule(locks == 1, good="Looking up the movie, storing it and sending the messages happen under one lock.",
           bad="`add_movie` doesn't do everything under one lock.", cost=2)
    q.rule("_followers[" not in source, bad="The followers of an actor are assigned directly, which can drop others. Use `setdefault`.", cost=1)
