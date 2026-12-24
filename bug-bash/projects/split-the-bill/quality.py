def check(q):
    q.rule(not q.has_float() and "round" not in q.calls(),
           good="Both functions stay in integer cents from start to finish.",
           bad="Money goes through a float or `round()`. Integer arithmetic keeps every cent exact.", cost=4)
    fn = q.fn("split_evenly")
    q.rule("divmod" in q.calls(fn) or "%" in q.source(fn),
           good="`split_evenly` works out the share and the leftover together, so the rule is easy to see.")
