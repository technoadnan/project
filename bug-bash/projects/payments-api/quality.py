def check(q):
    q.rule(not q.built_sql(), good="Every value goes into SQL through a placeholder.",
           bad="A query is put together from strings. Pass values with `?`.", cost=3)
    get = q.source(q.fn("AccountStore.get"))
    q.rule("sum(" in get.lower() and "sum(row" not in get.lower(), good="The database adds up the payments, so only one row comes back.",
           bad="The payments are added up in Python. `SUM` in SQL returns one row instead of all of them.", cost=2)
    direct = [name for name in ("create", "get", "pay") if ".connect" in " ".join(q.calls(q.fn(f"AccountStore.{name}")))]
    q.rule(not direct, good="All methods use `connection`, so committing and closing happen in one place.",
           bad=f"`{direct[0] if direct else ''}` opens the database itself. Use `connection`.", cost=2)
