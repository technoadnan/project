def check(q):
    create, update, find = (q.fn(f"FlagStore.{n}") for n in ("create", "update", "evaluate"))
    q.rule("normalize" in q.calls(create) and "normalize" in q.calls(update),
           good="Creating and updating go through the same `normalize`, so there is one definition of a valid flag.",
           bad="`create` and `update` don't share `normalize`, so an update can store what a create would refuse.", cost=2)
    q.rule(q.locks(create) and q.locks(update),
           good="Changes happen under one lock, and `with` always releases it.",
           bad="A change to the store isn't guarded by a lock in a `with` block.", cost=2)
    q.rule("hash" not in q.calls(), bad="Python's `hash()` gives another number in every process. Use `hashlib`.", cost=3)
    q.rule("matches" in q.calls(find) and "bucket" in q.calls(find),
           good="`evaluate` reads like the README: rules, then rollout, then the default.",
           bad="`evaluate` doesn't use `matches` and `bucket`, so the logic exists twice.", cost=2)
