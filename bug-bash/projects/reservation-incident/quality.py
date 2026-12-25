def check(q):
    reserve, cancel, run = q.fn("reserve"), q.fn("cancel"), q.fn("repair")
    q.rule("transaction" in q.calls(reserve) or "BEGIN" in q.source(reserve),
           good="`reserve` checks and writes inside one transaction, using the helper that was already there.",
           bad="`reserve` still writes outside a transaction, so its statements can be separated by another request.", cost=3)
    q.rule("MAX(" not in q.source(cancel).upper(),
           bad="`cancel` hides a wrong counter by stopping it at zero. Fix what makes it wrong.", cost=2)
    q.rule("DELETE" not in q.source().upper().replace("DELETED", ""),
           good="No code path deletes reservations, so the history survives the repair.",
           bad="The repair deletes rows. History that is gone can't be checked or restored.", cost=3)
    q.rule("sleep" not in q.source() and "retry" not in q.source().lower(),
           bad="Sleeping or retrying makes the race rarer and doesn't remove it.", cost=2)
    q.rule(not q.built_sql(), bad="A query is built from strings. Use `?` parameters.", cost=3)
    q.rule(run is not None and "commit" in q.source(run).lower(), bad="`repair` no longer controls its own transaction.", cost=1)
