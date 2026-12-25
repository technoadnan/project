import ast


def check(q):
    run, scan = q.fn("Deduplicator.run"), q.fn("Deduplicator.scan")
    opened = [n for n in ast.walk(ast.Module([t for t in q.trees.values()], [])) if isinstance(n, ast.Call)
              and isinstance(n.func, ast.Attribute) and n.func.attr == "open_file"]
    managed = [i.context_expr for t in q.trees.values() for n in ast.walk(t) if isinstance(n, ast.With) for i in n.items]
    q.rule(bool(opened) and all(o in managed for o in opened),
           good="Every file is opened with `with`, so it is closed even when reading fails.",
           bad="A file is opened without `with`. When reading fails it stays open.", cost=2)
    names = q.calls()
    q.rule("ThreadPoolExecutor" in names, good="One pool with a fixed size does the reading, so the load on the disk is predictable.",
           bad="There is no `ThreadPoolExecutor`, so files are read one after the other.", cost=2, minutes=15)
    broad = [n for t in q.trees.values() for n in ast.walk(t) if isinstance(n, ast.ExceptHandler) and n.type is not None
             and ast.unparse(n.type) in ("Exception", "BaseException")]
    q.rule(not broad, good="Only `OSError` counts as an unreadable file, so a bug in the code isn't mistaken for one.",
           bad="Catching `Exception` turns bugs in your own code into unreadable files. Catch `OSError`.", cost=2)
    q.rule(run is None or scan is None or "sorted" in q.calls(run) or ".sort" in q.calls(run),
           bad="The report isn't sorted, so its order depends on the file system.", cost=1)
