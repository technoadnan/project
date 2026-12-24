import ast


def check(q):
    update = q.fn("ItemStore.update")
    lines = {}
    for node in ast.walk(update) if update else ():
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute):
            lines.setdefault(node.func.attr, node.lineno)
    write = lines.get("find_one_and_update", 0)
    q.rule(write and lines.get("find_one", write) >= write,
           good="An update is one step in the database: the version is in its filter.",
           bad="`update` reads the item first and writes afterwards. Put the version in the filter of the update.", cost=3)
    caught = [name for name, (_, f) in q.functions().items() for n in ast.walk(f)
              if isinstance(n, ast.ExceptHandler) and (n.type is None or "InvalidId" not in ast.unparse(n.type))]
    q.rule(not caught, good="Errors of the database are translated in one place, `storage_error`.",
           bad=f"`{caught[0] if caught else ''}` catches errors of the database itself. Let them through to `storage_error`.", cost=2)
    direct = [name for name, (_, f) in q.functions().items() if name != "to_id" and "ObjectId" in ast.unparse(f)]
    q.rule(not direct, good="Ids from addresses are read by `to_id` everywhere.",
           bad=f"`{direct[0] if direct else ''}` builds an ObjectId itself. Use `to_id`, which handles malformed ids.", cost=1)
