import ast


def check(q):
    run = q.fn("Pipeline.run")
    calls = q.calls(run)
    shutdown = any(k.arg == "cancel_futures" for n in ast.walk(run) if isinstance(n, ast.Call) for k in n.keywords) if run else False
    q.rule(shutdown, good="The pool is shut down in one place, and work that hasn't started is cancelled there.",
           bad="Nothing cancels the waiting images when the caller stops early. Use `shutdown(cancel_futures=True)`.", cost=2)
    q.rule("list" not in calls and "sorted" not in calls,
           bad="`run` builds a list of the input. Take images one at a time.", cost=2)
    q.rule(".sleep" not in calls and "time.sleep" not in q.calls(),
           good="The code waits for futures and never polls or sleeps.",
           bad="Sleeping in a loop wastes time. Wait for the oldest future instead.", cost=2)
