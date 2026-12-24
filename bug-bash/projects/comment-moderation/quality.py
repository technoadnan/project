import ast


def check(q):
    create, edit, moderate = (q.fn(f"ReviewService.{n}") for n in ("create", "edit", "moderate"))
    q.rule("moderate" in str(q.calls(create)) and "moderate" in str(q.calls(edit)),
           good="New and edited texts go through the same `moderate`, so the rules for strikes exist once.",
           bad="`create` and `edit` don't share `moderate`, so one of them can forget a rule.", cost=2)
    q.rule(q.locks(create) and q.locks(edit),
           good="Both writes hold the lock, and `with` always releases it.",
           bad="`create` or `edit` works without the lock.", cost=2)
    chained = moderate is not None and any(isinstance(n, ast.Raise) and n.cause is not None for n in ast.walk(moderate))
    q.rule(chained, good="`CheckerDown` keeps the original error as its cause, which helps whoever has to find out why.",
           bad="The original error of the checker is lost. Use `raise CheckerDown(...) from exc`.", cost=1)
