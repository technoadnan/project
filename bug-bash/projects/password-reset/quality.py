def check(q):
    source = q.source()
    q.rule("_rows" not in source, good="The store is used only through `load` and `save`.",
           bad="The code reaches into the store. Use `load` and `save`, so the other team can change the rest.", cost=3)
    q.rule("random" not in q.calls() and "random." not in source, bad="`random` is predictable. Codes belong to `secrets`.", cost=2)
    q.rule("os.environ" not in q.source(q.cls("ResetService")),
           good="Only `config.py` knows about the environment.",
           bad="`ResetService` reads the environment itself. That belongs in `config.py`.", cost=2)
    q.rule("utcnow" not in source, bad="`utcnow()` returns a time without a time zone. Use `datetime.now(timezone.utc)`.", cost=2)
