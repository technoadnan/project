import ast


def check(q):
    rewind, prepare, run = q.fn("rewind"), q.fn("prepare"), q.fn("Session.request")
    q.rule(".read" not in " ".join(q.calls(rewind)) and ".read" not in " ".join(q.calls(prepare)),
           good="Streams stay streams: no upload is loaded into memory.",
           bad="The body is read into memory. With an upload of several gigabytes that fails, and most requests are never redirected.", cost=3)
    q.rule(not q.uses("sleep") and "retry" not in q.source().lower(),
           bad="Waiting or trying again hides the timeout. The server gets fewer bytes than announced, and that has a cause.", cost=3)
    broad = [n for n in ast.walk(run) if isinstance(n, ast.ExceptHandler)] if run else []
    q.rule(not broad, bad="`Session.request` catches errors that the caller should see.", cost=2)
    q.rule(all(name in q.calls(q.fn("Session._next")) for name in ("next_url", "next_method", "keeps_credentials", "rewind")),
           good="Each rule for redirects still has one function, and `_next` only puts them together.",
           bad="`_next` works around the functions in `redirects.py` instead of using them.", cost=2)
