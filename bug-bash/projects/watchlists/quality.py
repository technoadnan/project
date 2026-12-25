def check(q):
    q.rule(not q.built_sql(), good="Every value goes into SQL through a placeholder.",
           bad="A query is put together from strings. Pass values with `?`.", cost=3)
    opens = q.source().count("sqlite3.connect(")
    q.rule(opens == 1, good="Only `connection` opens the database, so no method can forget to commit or close.",
           bad="A method opens the database on its own and has to remember the commit, the foreign keys and the closing.", cost=2)
    names = [n for n in ("rename", "delete", "add", "remove") if "self._find" not in q.calls(q.fn(f"WatchlistService.{n}"))]
    q.rule(not names, good="Every method looks a list up through `_find`, where the owner is checked.",
           bad=f"`{names[0] if names else ''}` doesn't look the list up through `_find`, so the check of the owner exists twice.", cost=2)
