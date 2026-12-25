import ast


def check(q):
    kept = [name for name, (_, f) in q.functions().items() for n in ast.walk(f) if isinstance(n, (ast.Nonlocal, ast.Global))]
    q.rule(not kept, good="The rules are plain functions without a memory, so they can be shared by all customers.",
           bad=f"`{kept[0] if kept else ''}` changes a variable outside of itself, so it behaves differently the next time.", cost=2)
    weekend = q.source(q.fn("this_weekend"))
    q.rule("now" in weekend and ".now()" not in weekend and ".today()" not in weekend,
           bad="`this_weekend` looks at the clock itself. Use the `now` it is given, or nobody can test it.", cost=2)
    loops = sum(isinstance(n, (ast.For, ast.While)) for n in ast.walk(q.fn("recommend"))) if q.fn("recommend") else 0
    q.rule(loops <= 2, bad="`recommend` has many loops. Collect the tiers, then remove repeated events, then cut the list.", cost=1)
