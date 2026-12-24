import ast


def check(q):
    feed, everything = q.fn("TraceProcessor.feed"), q.fn("events")
    q.rule("check_sample" in q.calls(feed) and "check_sample" in q.calls(q.fn("runs")),
           good="Runs and events check their samples with the same function.",
           bad="Samples are checked in several places. Use `check_sample` everywhere.", cost=2)
    grows = [n for f in (everything, q.fn("runs")) if f for n in ast.walk(f)
             if isinstance(n, ast.Call) and ast.unparse(n.func) in ("list", "sorted") or isinstance(n, ast.Attribute) and n.attr in ("append", "extend")]
    q.rule(not grows, good="Nothing collects the recording, so its length doesn't matter.",
           bad="The recording is collected in a list. An hour of samples may not fit into memory.", cost=2)
    q.rule(".deepcopy" not in q.calls(q.fn("TraceProcessor.snapshot")) and "pickle" not in q.source(),
           bad="The snapshot has to be plain data for JSON, not a copy of Python objects.", cost=1)
