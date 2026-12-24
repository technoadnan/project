def check(q):
    q.rule(not q.built_sql(),
           good="Every SQL statement uses `?` parameters, so no input can change a query.",
           bad="A query is built from strings. Use `?` parameters, or a code can carry SQL.", cost=4, minutes=15)
    create = q.source(q.fn("Shortener.create")) + q.source(q.fn("_insert")) if q.fn("_insert") else q.source(q.fn("Shortener.create"))
    q.rule("IntegrityError" in create,
           good="The primary key decides who gets a code, so there is no gap between checking and inserting.",
           bad="Whether a code is free is checked before the insert. Insert, and handle `IntegrityError`.", cost=2, minutes=10)
    q.rule("NotFound" not in q.source(q.fn("follow_link")) and "Expired" not in q.source(q.fn("follow_link")),
           good="The HTTP layer only translates; the rules stay in the service.",
           bad="`follow_link` repeats error handling that `on_error` already does.", cost=1)
