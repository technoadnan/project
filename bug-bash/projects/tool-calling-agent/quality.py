import ast


def check(q):
    run, run_calls, tool = q.fn("Agent.run"), q.fn("Agent.run_calls"), q.fn("run_tool")
    q.rule("self.run_calls" in q.calls(run) and "check_reply" in q.calls(run),
           good="`run` is a short loop: ask, check, run the calls, ask again.",
           bad="`run` does the checking or the calling itself. Use `check_reply` and `run_calls`.", cost=2)
    broad = [h for f in (run, run_calls) if f for h in ast.walk(f) if isinstance(h, ast.ExceptHandler)]
    q.rule(not broad, good="Errors are caught in one place, around the tool, so mistakes in the loop still show up.",
           bad="The loop catches exceptions too, so its own mistakes look like failing tools.", cost=2)
    bare = [h for h in ast.walk(tool) if isinstance(h, ast.ExceptHandler) and (h.type is None or ast.unparse(h.type) == "BaseException")] if tool else []
    q.rule(not bare, bad="`run_tool` catches everything, even Ctrl+C. `except Exception` is enough.", cost=1)
    pools = [n for f in (run_calls,) if f for n in ast.walk(f) if isinstance(n, ast.With) and "Executor" in ast.unparse(n.items[0].context_expr)]
    q.rule(bool(pools) or "Executor" not in q.source(run_calls), bad="The pool isn't closed. Use it with `with`.", cost=2)
