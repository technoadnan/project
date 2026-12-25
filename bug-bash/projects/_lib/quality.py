"""Rule-based code-quality score (20 points) with an estimated clean-up time.

General checks look for the things reviewers flag in any code base. A project
adds its own in quality.py as `def check(q)`, using the helpers on Quality:

    q.rule(ok, good="...", bad="...", cost=2)      one check, two outcomes
    q.fn("Class.method")                           its syntax tree, or None
    q.calls(node), q.source(node), q.uses("name")  what a piece of code does
"""

import ast
import re

STUB = "NotImplementedError"
BRANCH = (ast.If, ast.For, ast.While, ast.ExceptHandler, ast.IfExp, ast.Assert, ast.comprehension)
NESTS = (ast.If, ast.For, ast.While, ast.Try, ast.With)


def dotted(node):
    """'a.b.c' for a Name/Attribute chain, else ''."""
    parts = []
    while isinstance(node, ast.Attribute):
        parts.append(node.attr)
        node = node.value
    if isinstance(node, ast.Name):
        parts.append(node.id)
    elif parts:
        parts.append("")
    return ".".join(reversed(parts))


class Quality:
    def __init__(self, files, starter, modules):
        self.files, self.starter, self.modules = files, starter, modules
        self.trees = {m: ast.parse(files[m]) for m in modules}
        self.old = {}
        for m in modules:
            if m in starter:
                try:
                    self.old[m] = ast.parse(starter[m])
                except SyntaxError:
                    pass
        self.notes = []

    # ------------------------------------------------------------- reporting
    def good(self, text):
        self.notes.append({"kind": "good", "text": text})

    def bad(self, text, cost=1, minutes=None):
        self.notes.append({"kind": "bad", "text": text, "cost": cost, "minutes": minutes or max(2, round(cost * 5))})

    def rule(self, ok, good=None, bad=None, cost=1, minutes=None):
        if ok:
            if good:
                self.good(good)
        elif bad:
            self.bad(bad, cost, minutes)
        return ok

    # --------------------------------------------------------------- lookups
    def functions(self, trees=None):
        """{'func' or 'Class.method': (module, node)} for every function."""
        found = {}

        def visit(module, body, prefix):
            for node in body:
                if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                    found[prefix + node.name] = (module, node)
                    visit(module, [n for n in node.body if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef))],
                          prefix + node.name + ".")
                elif isinstance(node, ast.ClassDef):
                    visit(module, node.body, prefix + node.name + ".")
        for module, tree in (self.trees if trees is None else trees).items():
            visit(module, tree.body, "")
        return found

    def fn(self, name):
        found = self.functions()
        if name in found:
            return found[name][1]
        for key, (_, node) in found.items():
            if key.split(".")[-1] == name:
                return node
        return None

    def cls(self, name):
        for tree in self.trees.values():
            for node in ast.walk(tree):
                if isinstance(node, ast.ClassDef) and node.name == name:
                    return node
        return None

    def _nodes(self, node):
        if node is None:
            for tree in self.trees.values():
                yield from ast.walk(tree)
        else:
            yield from ast.walk(node)

    def calls(self, node=None):
        """Names called in node (or everywhere): 'round', 'time.time', '.append'."""
        names = set()
        for n in self._nodes(node):
            if isinstance(n, ast.Call):
                name = dotted(n.func)
                names.add(name)
                if isinstance(n.func, ast.Attribute):
                    names.add("." + n.func.attr)
        return names

    def uses(self, name, node=None):
        """True if the identifier or attribute appears in node (or anywhere)."""
        for n in self._nodes(node):
            if isinstance(n, ast.Name) and n.id == name or isinstance(n, ast.Attribute) and n.attr == name:
                return True
            if isinstance(n, ast.alias) and name in (n.name.split(".")[0], n.asname):
                return True
        return False

    def source(self, node=None):
        if node is None:
            return "\n".join(self.files[m] for m in self.modules)
        for m, tree in self.trees.items():
            for n in ast.walk(tree):
                if n is node:
                    return ast.get_source_segment(self.files[m], node) or ""
        return ast.unparse(node)

    def has_float(self, node=None):
        return any(isinstance(n, ast.Constant) and isinstance(n.value, float) for n in self._nodes(node)) \
            or any(isinstance(n, ast.BinOp) and isinstance(n.op, ast.Div) for n in self._nodes(node)) \
            or "float" in self.calls(node)

    def locks(self, node):
        """True if node holds a lock through `with`."""
        for n in ast.walk(node) if node is not None else ():
            if isinstance(n, ast.With) and any("lock" in ast.unparse(i.context_expr).lower() for i in n.items):
                return True
        return False

    def built_sql(self):
        """SQL strings put together with f-strings, %, + or format()."""
        word = re.compile(r"\b(select|insert|update|delete|where|values|order by)\b", re.I)
        hits = []
        for n in self._nodes(None):
            if isinstance(n, ast.JoinedStr):
                text = "".join(v.value for v in n.values if isinstance(v, ast.Constant) and isinstance(v.value, str))
                if word.search(text) and any(isinstance(v, ast.FormattedValue) for v in n.values):
                    hits.append(n)
            elif isinstance(n, ast.BinOp) and isinstance(n.op, (ast.Mod, ast.Add)):
                left = n.left
                if isinstance(left, ast.Constant) and isinstance(left.value, str) and word.search(left.value):
                    hits.append(n)
            elif isinstance(n, ast.Call) and isinstance(n.func, ast.Attribute) and n.func.attr == "format":
                base = n.func.value
                if isinstance(base, ast.Constant) and isinstance(base.value, str) and word.search(base.value):
                    hits.append(n)
        return hits


def _depth(node, level=0):
    deepest = level
    for child in ast.iter_child_nodes(node):
        if isinstance(child, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef, ast.Lambda)):
            continue
        step = 1 if isinstance(child, NESTS) else 0
        if isinstance(node, ast.If) and isinstance(child, ast.If) and child in node.orelse and len(node.orelse) == 1:
            step = 0    # elif
        deepest = max(deepest, _depth(child, level + step))
    return deepest


def _complexity(node):
    total = 1
    for n in ast.walk(node):
        if isinstance(n, BRANCH):
            total += 1
        elif isinstance(n, ast.BoolOp):
            total += len(n.values) - 1
    return total


def _length(node):
    first = node.body[0]
    skip = 0
    if isinstance(first, ast.Expr) and isinstance(first.value, ast.Constant) and isinstance(first.value.value, str):
        skip = first.end_lineno - first.lineno + 1
    return node.end_lineno - node.lineno + 1 - skip


def _is_stub(node):
    return any(isinstance(n, ast.Raise) and n.exc is not None and STUB in ast.unparse(n.exc) for n in node.body)


def _name(key):
    return f"`{key.split('.')[-1]}`"


def _params(node):
    a = node.args
    names = [p.arg for p in a.posonlyargs + a.args]
    required = names[:len(names) - len(a.defaults)] if a.defaults else names
    return names, required, bool(a.vararg)


def _general(q):
    functions = q.functions()
    old_functions = q.functions(q.old)

    stubs = [k for k, (_, n) in functions.items() if _is_stub(n)]
    if stubs:
        shown = ", ".join(_name(k) for k in stubs[:4]) + (" and others" if len(stubs) > 4 else "")
        q.bad(f"{shown} still {'raises' if len(stubs) == 1 else 'raise'} `{STUB}`.", min(14, 5 * len(stubs)), 20 * len(stubs))

    # Public names other code relies on.
    for key, (_, old) in old_functions.items():
        if key.split(".")[-1].startswith("_") and not key.endswith("__init__"):
            continue
        if key not in functions:
            q.bad(f"The public function {_name(key)} is gone, and other code calls it.", 3)
            continue
        names, _, _ = _params(old)
        new_names, new_required, star = _params(functions[key][1])
        if not star and (new_names[:len(names)] != names or set(new_required) - set(names)):
            q.bad(f"The signature of {_name(key)} changed, which breaks existing callers.", 3)

    longest, deepest, worst = ("", 0), ("", 0), ("", 0)
    for key, (_, node) in functions.items():
        longest = max(longest, (key, _length(node)), key=lambda p: p[1])
        deepest = max(deepest, (key, _depth(node)), key=lambda p: p[1])
        worst = max(worst, (key, _complexity(node)), key=lambda p: p[1])
    q.metrics = {"longest": longest, "deepest": deepest, "complexity": worst}
    if longest[1] > 60:
        q.bad(f"{_name(longest[0])} is {longest[1]} lines long. Split it into named steps.", 2, 20)
    if worst[1] > 16:
        q.bad(f"{_name(worst[0])} has {worst[1] - 1} branches, which is hard to test and to change.", 2, 20)
    if deepest[1] > 4:
        q.bad(f"{_name(deepest[0])} nests blocks {deepest[1]} levels deep. Return early or extract a helper.", 1, 10)

    prints, bare, swallowed, defaults, none_eq, manual = [], [], [], [], [], []
    for key, (_, node) in functions.items():
        for n in ast.walk(node):
            if isinstance(n, ast.Call) and dotted(n.func) in ("print", "breakpoint", "pdb.set_trace"):
                prints.append(key)
            elif isinstance(n, ast.ExceptHandler):
                body_is_pass = all(isinstance(s, ast.Pass) for s in n.body)
                if n.type is None and not any(isinstance(s, ast.Raise) for s in ast.walk(n)):
                    bare.append(key)
                elif body_is_pass and n.type is not None and ast.unparse(n.type) in ("Exception", "BaseException"):
                    swallowed.append(key)
            elif isinstance(n, ast.Compare) and any(isinstance(o, (ast.Eq, ast.NotEq)) for o in n.ops):
                if any(isinstance(c, ast.Constant) and c.value is None for c in n.comparators):
                    none_eq.append(key)
            elif isinstance(n, ast.Call) and isinstance(n.func, ast.Attribute) and n.func.attr == "acquire":
                manual.append(key)
        for d in node.args.defaults + [d for d in node.args.kw_defaults if d is not None]:
            if isinstance(d, (ast.List, ast.Dict, ast.Set)) or isinstance(d, ast.Call) and dotted(d.func) in ("list", "dict", "set"):
                defaults.append(key)
        if manual and any(isinstance(n, ast.Try) and n.finalbody for n in ast.walk(node)):
            manual = [k for k in manual if k != key]
    if prints:
        q.bad(f"Leftover debug output in {_name(prints[0])}.", 1, 2)
    if bare:
        q.bad(f"A bare `except:` in {_name(bare[0])} also hides typos and Ctrl+C. Name the exception.", 2, 5)
    if swallowed:
        q.bad(f"{_name(swallowed[0])} swallows every exception with `pass`, so real failures disappear.", 2, 10)
    if defaults:
        q.bad(f"{_name(defaults[0])} has a mutable default argument, which every call shares.", 2, 5)
    if none_eq:
        q.bad(f"{_name(none_eq[0])} compares to `None` with `==`. Use `is None`.", 0.5, 2)
    if manual:
        q.bad(f"{_name(manual[0])} calls `acquire()` without `with` or `finally`, so an exception leaves the lock held.", 2, 5)

    # Imports nobody uses.
    for module, tree in q.trees.items():
        used = {n.id for n in ast.walk(tree) if isinstance(n, ast.Name)}
        exported = q.files[module]
        unused = []
        for n in tree.body:
            if isinstance(n, (ast.Import, ast.ImportFrom)) and getattr(n, "module", "") != "__future__":
                for a in n.names:
                    bound = (a.asname or a.name).split(".")[0]
                    if bound not in used and bound != "*" and not re.search(rf"__all__.*{re.escape(bound)}", exported, re.S):
                        unused.append(bound)
        if unused:
            q.bad(f"`{module}` imports {', '.join(f'`{u}`' for u in unused[:3])} without using "
                  f"{'it' if len(unused) == 1 else 'them'}.", 0.5, 2)

    # Commented-out code and very long lines.
    dead = re.compile(r"^\s*#\s*(def \w+\(|return\b.*[\w)\]]$|if .*:$|for .* in .*:$|import \w+$|self\.\w+ ?=|\w+ = [\w(\[{'\"]|\w+\(.*\)$)")
    for module in q.modules:
        old_lines = set(q.starter.get(module, "").split("\n"))
        lines = [line for line in q.files[module].split("\n") if line not in old_lines]
        if sum(bool(dead.match(line)) for line in lines) >= 1:
            q.bad(f"Commented-out code left in `{module}`. Delete it: version control keeps the history.", 1, 2)
        if any(len(line) > 120 for line in lines):
            q.bad(f"Lines over 120 characters in `{module}` are hard to review.", 0.5, 3)

    # The same run of statements in two places.
    seen, repeated = {}, None
    known = set()
    for source, tree_map in (("old", q.old), ("new", q.trees)):
        for module, tree in tree_map.items():
            for n in ast.walk(tree):
                for field in ("body", "orelse", "finalbody"):
                    body = getattr(n, field, None)
                    if not isinstance(body, list) or isinstance(n, (ast.Module, ast.ClassDef)):
                        continue
                    for i in range(len(body) - 2):
                        window = body[i:i + 3]
                        if window[-1].end_lineno - window[0].lineno < 4:
                            continue
                        key = "|".join(ast.dump(s) for s in window)
                        where = (module, window[0].lineno, window[-1].end_lineno)
                        if source == "old":
                            known.add(key)
                        elif key in seen and seen[key][0] == module and seen[key][2] < where[1] and key not in known:
                            repeated = repeated or (module, seen[key][1], where[1])
                        else:
                            seen.setdefault(key, where)
    if repeated:
        q.bad(f"Lines {repeated[1]} and {repeated[2]} of `{repeated[0]}` start the same block of code. "
              "Move it into one function.", 2, 10)


def _grade(minutes, lines):
    ratio = minutes / max(40, lines)
    return "A" if ratio <= 0.08 else "B" if ratio <= 0.25 else "C"


def grade(files, starter, modules, checks=""):
    """{"score": 0-20, "notes": [...], "grade": "A".."C", "minutes": n}"""
    modules = [m for m in modules if m in files]
    lines = sum(1 for m in modules for line in files[m].split("\n") if line.strip())
    try:
        q = Quality(files, starter, modules)
    except SyntaxError as exc:
        return {"score": 0, "grade": "C", "minutes": 30, "lines": lines, "metrics": {},
                "notes": [{"kind": "bad", "cost": 20, "minutes": 30,
                           "text": f"The code doesn't parse: {exc.msg} (line {exc.lineno})."}]}
    if checks:
        scope = {}
        exec(compile(checks, "checks", "exec"), scope)
        scope["check"](q)
    _general(q)
    lost = sum(n.get("cost", 0) for n in q.notes)
    minutes = sum(n.get("minutes", 0) for n in q.notes if n["kind"] == "bad")
    if not any(n["kind"] == "good" for n in q.notes) and not any(n.get("cost", 0) >= 3 for n in q.notes):
        name, size = q.metrics["longest"]
        q.good(f"Functions stay small: the longest, {_name(name)}, is {size} lines, and nothing nests deeper "
               f"than {q.metrics['deepest'][1]} levels.")
    return {"score": max(0, round(20 - lost, 1)), "notes": q.notes, "grade": _grade(minutes, lines), "minutes": minutes,
            "lines": lines, "metrics": q.metrics}
