import ast


def check(q):
    check_fn, clean = q.fn("Gate.check"), q.fn("clean_keywords")
    shared = (q.calls(check_fn) & q.calls(clean)) & {name.split(".")[-1] for name in q.functions()}
    q.rule(bool(shared), good="Texts and keywords go through the same function before they are compared, so they can't drift apart.",
           bad="Texts and keywords are normalized in two places. One shared function keeps them the same.", cost=2)
    q.rule(all(q.locks(q.fn(f"Gate.{name}")) for name in ("configure", "check", "block", "unblock")),
           good="Every method that changes something holds the lock.",
           bad="Not every method that changes something holds the lock.", cost=2)
    q.rule("casefold" in q.source(), bad="`lower()` treats `Straße` and `STRASSE` as different. `casefold()` is made for comparing.", cost=1)
