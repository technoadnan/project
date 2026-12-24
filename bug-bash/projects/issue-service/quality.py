def check(q):
    methods = {n: q.fn(f"IssueService.{n}") for n in ("create", "get", "set_status", "list")}
    shared = [name for name in q.calls(methods["create"]) if name.startswith("self._")]
    q.rule(any(all(name in q.calls(m) for m in methods.values()) for name in shared),
           good="All four methods ask the same function whether the user may do this, so no method can forget it.",
           bad="The access check is repeated in each method. One shared function can't be forgotten in one place.", cost=2,
           minutes=15)
    q.rule(q.locks(methods["create"]) and q.locks(methods["set_status"]),
           good="Both writes hold one lock from the first look to the last change.",
           bad="A write isn't guarded by a lock in a `with` block.", cost=2)
    q.rule("clean_issue" in q.calls(methods["create"]),
           bad="`create` doesn't use `clean_issue`, so the input rules exist twice.", cost=2)
