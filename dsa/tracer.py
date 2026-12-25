"""Runs an algorithm line by line and records what every variable held.
Used twice: at build time for the recorded animations, and in the browser for code you write."""
import sys, ast, json, math, heapq, bisect, random, itertools, functools, typing, io, contextlib
from collections import deque, defaultdict, Counter, OrderedDict

FILE = "<algo>"

class ListNode:
    def __init__(self, val=0, next=None):
        self.val, self.next = val, next

class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val, self.left, self.right = val, left, right

def linked(vals, loop=None):
    nodes = [ListNode(v) for v in vals]
    for a, b in zip(nodes, nodes[1:]):
        a.next = b
    if loop is not None and nodes:
        nodes[-1].next = nodes[loop]
    return nodes[0] if nodes else None

def tree(vals):
    if not vals:
        return None
    root = TreeNode(vals[0]); q = deque([root]); i = 1
    while q and i < len(vals):
        n = q.popleft()
        for side in ("left", "right"):
            if i < len(vals):
                if vals[i] is not None:
                    c = TreeNode(vals[i]); setattr(n, side, c); q.append(c)
                i += 1
    return root

def find(root, v):
    if root is None or root.val == v:
        return root
    return find(root.left, v) or find(root.right, v)

def namespace():
    ns = dict(ListNode=ListNode, TreeNode=TreeNode, linked=linked, tree=tree, find=find,
              deque=deque, defaultdict=defaultdict, Counter=Counter, OrderedDict=OrderedDict,
              heapq=heapq, bisect=bisect, math=math, itertools=itertools, functools=functools,
              heappush=heapq.heappush, heappop=heapq.heappop, heapify=heapq.heapify,
              inf=math.inf)
    # what LeetCode has ready as well, so code from there runs here
    for m, names in ((typing, "Any Callable DefaultDict Deque Dict FrozenSet Iterable Iterator List Optional Sequence Set Tuple Union"),
                     (heapq, "heappushpop heapreplace nlargest nsmallest"), (bisect, "bisect_left bisect_right insort"), (math, "ceil floor gcd sqrt"),
                     (functools, "cache lru_cache reduce cmp_to_key"), (itertools, "accumulate combinations permutations product pairwise")):
        ns.update({k: getattr(m, k) for k in names.split()})
    ns["__name__"] = "algo"
    return ns

def plain(v, reg=None, d=0):
    if v is None or isinstance(v, (bool, str)):
        return v
    if isinstance(v, int):
        return v if abs(v) < 2**53 else str(v)
    if isinstance(v, float):
        if math.isinf(v):
            return "∞" if v > 0 else "-∞"
        return None if math.isnan(v) else round(v, 3)
    if d > 5:
        return "…"
    if isinstance(v, (list, tuple, deque)):
        return [plain(x, reg, d + 1) for x in itertools.islice(v, 60)]
    if isinstance(v, dict):
        return {"$m": [[plain(k, reg, d + 1), plain(x, reg, d + 1)] for k, x in itertools.islice(v.items(), 60)]}
    if isinstance(v, (set, frozenset)):
        try: items = sorted(v)
        except TypeError: items = list(v)
        return {"$s": [plain(x, reg, d + 1) for x in items[:60]]}
    if isinstance(v, (ListNode, TreeNode)):
        if reg is not None:
            return {"$n": reg.add(v)}
        return result(v)
    return "<" + type(v).__name__ + ">"

def text(v):
    """A plain() value written the way Python prints it."""
    if isinstance(v, str): return v if v in ("∞", "-∞", "…") else repr(v)
    if isinstance(v, list): return "[" + ", ".join(map(text, v)) + "]"
    return repr(v)

def result(v):
    """Return value in a form that can be compared: lists and trees become plain lists."""
    if isinstance(v, ListNode):
        out, seen = [], set()
        while v and id(v) not in seen and len(out) < 60:
            seen.add(id(v)); out.append(v.val); v = v.next
        return out
    if isinstance(v, TreeNode):
        out, q = [], deque([v])
        while q and len(out) < 100:
            n = q.popleft()
            out.append(n.val if n else None)
            if n: q.extend((n.left, n.right))
        while out and out[-1] is None: out.pop()
        return out
    if isinstance(v, (list, tuple)):
        return [result(x) for x in v]
    return plain(v)

class Nodes:
    def __init__(self): self.ids, self.items = {}, []
    def add(self, n):
        if id(n) not in self.ids:
            self.ids[id(n)] = len(self.items); self.items.append(n)
            todo = [n.next] if isinstance(n, ListNode) else [n.left, n.right]
            for m in todo:
                if m is not None: self.add(m)
        return self.ids[id(n)]
    def table(self):
        i = 0
        out = []
        ref = lambda m: None if m is None else self.add(m)
        while i < len(self.items):
            n = self.items[i]; i += 1
            v = plain(n.val)
            out.append([v, ref(n.next)] if isinstance(n, ListNode) else [v, ref(n.left), ref(n.right)])
        return out

class NotSimple(Exception): pass

def value(n, env):
    """Evaluate only things that cannot change state."""
    if isinstance(n, ast.Constant): return n.value
    if isinstance(n, ast.Name):
        if n.id in env: return env[n.id]
        raise NotSimple
    if isinstance(n, ast.Attribute) and n.attr in ("val", "next", "left", "right"):
        o = value(n.value, env)
        if o is None: raise NotSimple
        return getattr(o, n.attr)
    if isinstance(n, ast.Subscript) and not isinstance(n.slice, ast.Slice):
        o, k = value(n.value, env), value(n.slice, env)
        if isinstance(o, dict):
            if k in o: return o[k]
            if isinstance(o, Counter): return 0
            if isinstance(o, defaultdict) and o.default_factory: return o.default_factory()
            raise NotSimple
        return o[k]
    if isinstance(n, ast.BinOp) and isinstance(n.op, (ast.Add, ast.Sub, ast.Mult, ast.FloorDiv, ast.Mod)):
        a, b = value(n.left, env), value(n.right, env)
        if isinstance(a, bool) or not isinstance(a, (int, float)) or not isinstance(b, (int, float)): raise NotSimple
        return {ast.Add: lambda: a + b, ast.Sub: lambda: a - b, ast.Mult: lambda: a * b,
                ast.FloorDiv: lambda: a // b, ast.Mod: lambda: a % b}[type(n.op)]()
    if isinstance(n, ast.UnaryOp) and isinstance(n.op, ast.USub): return -value(n.operand, env)
    if isinstance(n, ast.Tuple): return tuple(value(e, env) for e in n.elts)
    if isinstance(n, ast.Call) and isinstance(n.func, ast.Name) and n.func.id == "len" and len(n.args) == 1:
        return len(value(n.args[0], env))
    raise NotSimple

class Fill(ast.NodeTransformer):
    def __init__(self, env): self.env = env
    def visit(self, n):
        if isinstance(n, (ast.Name, ast.Subscript, ast.Attribute)) or (isinstance(n, ast.Call) and isinstance(n.func, ast.Name) and n.func.id == "len"):
            try: v = value(n, self.env)
            except Exception: v = NotSimple
            if v is None or isinstance(v, (bool, int, str)) or (isinstance(v, float)):
                if isinstance(v, float) and math.isinf(v): return ast.Name(id="∞" if v > 0 else "-∞")
                return ast.Constant(value=round(v, 3) if isinstance(v, float) else v)
            if isinstance(v, (ListNode, TreeNode)): return ast.Name(id="node(%s)" % v.val)
            if isinstance(n, ast.Call): return n
            if isinstance(n, ast.Name): return n
            if isinstance(n, ast.Attribute): return n
        if isinstance(n, ast.Call):
            n.args = [self.visit(a) for a in n.args]; return n
        return self.generic_visit(n)

def filled(node, env):
    import copy
    try: return ast.unparse(ast.fix_missing_locations(Fill(env).visit(copy.deepcopy(node))))
    except Exception: return None

class TooLong(Exception): pass

def line_of(e):
    """The last line of the written code that the error passed through."""
    tb, ln = e.__traceback__, None
    while tb:
        if tb.tb_frame.f_code.co_filename == FILE: ln = tb.tb_lineno
        tb = tb.tb_next
    return " (line %d)" % ln if ln else ""

def capped():
    """Counts steps and stops an endless loop."""
    steps = [0]
    def on(f, what, arg):
        steps[0] += 1
        if steps[0] > CAP: raise TooLong("ran too long")
        return on
    return on

def trace(code, call, limit=700):
    try: mod = ast.parse(code, FILE)
    except SyntaxError as e: return {"frames": [], "result": None, "error": "%s: %s (line %s)" % (type(e).__name__, e.msg, e.lineno)}
    try: args_call = compile(call.strip(), "<call>", "eval")
    except SyntaxError as e: return {"frames": [], "result": None, "error": "The input isn't valid Python: " + e.msg}
    info = {}
    for n in ast.walk(mod):
        if isinstance(n, (ast.If, ast.While)): info[n.lineno] = ("if", n)
        elif isinstance(n, (ast.Assign, ast.AugAssign, ast.Return, ast.Expr)): info.setdefault(n.lineno, ("do", n))
    ns = namespace(); old = sys.gettrace()
    try: sys.settrace(capped()); exec(compile(mod, FILE, "exec"), ns)
    except TooLong: return {"frames": [], "result": None, "error": "A loop outside the function never finishes."}
    except BaseException as e: sys.settrace(old); return {"frames": [], "result": None, "error": "%s: %s%s" % (type(e).__name__, e, line_of(e))}
    finally: sys.settrace(old)
    reg, ev, stack = Nodes(), [], []
    skip = (type(sys), type(trace), type, type(len))

    names = {}
    def label(f):
        """The call as it was made, e.g. fib(3)."""
        c = f.f_code; loc = dict(f.f_locals); args = []
        for a in c.co_varnames[:c.co_argcount]:
            if a in loc and a != "self":
                v = loc[a]
                if isinstance(v, (ListNode, TreeNode)): args.append(str(v.val))
                elif v is None or isinstance(v, (int, float, bool)): args.append("None" if v is None else str(plain(v)))
                elif isinstance(v, str): args.append(repr(v) if len(v) < 14 else "…")
                elif isinstance(v, (list, tuple)) and len(repr(v)) < 14: args.append(repr(v))
        return c.co_name + "(" + ", ".join(args) + ")"

    def snap():
        env = {}
        for f in stack:
            for k, v in dict(f.f_locals).items():
                if k[0] != "_" and k != "self" and not isinstance(v, skip) and not callable(v): env[k] = v
        st = {k: plain(v, reg) for k, v in env.items()}
        return st, [names[id(f)] for f in stack], reg.table() if reg.items or any(isinstance(v, (ListNode, TreeNode)) for v in env.values()) else None

    def on(f, what, arg):
        if f.f_code.co_filename != FILE or f.f_code.co_name[0] == "<": return None
        if what == "call":
            stack.append(f); names[id(f)] = label(f); return on
        if what == "exception": return on
        if len(ev) >= limit:
            raise TooLong("Stopped after %d steps. A long input, or a loop that never moves its pointer." % limit)
        if what == "line":
            txt = None
            kind, n = info.get(f.f_lineno, (None, None))
            env = {}
            for g in stack: env.update(dict(g.f_locals))
            if kind == "if":
                txt = ast.unparse(n.test); got = filled(n.test, env)
                txt = txt if got == txt or got is None else got
            elif kind == "do" and isinstance(n, ast.Assign) and not isinstance(n.value, (ast.Constant, ast.List, ast.Dict, ast.ListComp)):
                got = filled(n.value, env)
                if got and len(got) < 60 and len(n.targets) == 1: txt = ast.unparse(n.targets[0]) + " = " + got
            elif kind == "do" and isinstance(n, ast.AugAssign):
                got = filled(n.value, env); op = ast.unparse(n).split("=")[0].split()[-1]
                try: cur = value(n.target, env)
                except Exception: cur = None
                if got and isinstance(cur, (int, float)) and not isinstance(cur, bool): txt = "%s = %s %s %s" % (ast.unparse(n.target), plain(cur), op, got)
            elif kind == "do" and isinstance(n, ast.Expr) and isinstance(n.value, ast.Call):
                got = filled(n.value, env)
                if got and len(got) < 70: txt = got
            ev.append(dict(l=f.f_lineno, f=id(f), t=txt, k=kind, body=n.body[0].lineno if kind == "if" else 0, s=snap()))
        elif what == "return":
            got = plain(arg, None) if not isinstance(arg, (ListNode, TreeNode)) else "node(%s)" % arg.val
            last = ev[-1] if ev else None
            r = text(got) if not isinstance(got, str) or not got.startswith("node(") else got
            if isinstance(got, dict): r = "…"
            kind, n = info.get(f.f_lineno, (None, None))
            if kind == "do" and isinstance(n, ast.Return):
                t = "return " + (r if len(r) < 80 else r[:78] + "…")
            else: t = None
            if last and last["f"] == id(f) and last["l"] == f.f_lineno:
                if t: last["t"] = t
            elif t: ev.append(dict(l=f.f_lineno, f=id(f), t=t, k="ret", body=0, s=snap()))
            ev.append(dict(end=1, f=id(f), s=snap()))
            if stack and stack[-1] is f: stack.pop()
        return on

    err = None; res = None
    old = sys.gettrace()
    sys.setrecursionlimit(max(sys.getrecursionlimit(), 1500))
    sys.settrace(on)
    try: res = eval(args_call, ns)
    except TooLong as e: err = str(e)
    except RecursionError: err = "RecursionError: the calls never reach a base case."
    except BaseException as e: err = "%s: %s%s" % (type(e).__name__, e, line_of(e))
    finally: sys.settrace(old)

    frames, prev, pk, pn = [], {}, None, None
    for i, e in enumerate(ev):
        if "end" in e: continue
        after = ev[i + 1]["s"] if i + 1 < len(ev) else e["s"]
        st, calls, table = after
        fr = {"l": e["l"]}
        t = e["t"]
        if e["k"] == "if":
            nx = next((x for x in ev[i + 1:] if x["f"] == e["f"]), None)
            if nx and "end" not in nx and e["body"] != e["l"]: fr["v"] = 1 if nx["l"] == e["body"] else 0
        elif t and " = " in t and e["k"] == "do":
            name = t.split(" = ")[0]
            if name.isidentifier() and name in st and not isinstance(st[name], (dict, list)):
                want = text(st[name])
                if t.split(" = ", 1)[1] != want: t += " = " + want
        if t: fr["t"] = t
        d = {k: v for k, v in st.items() if k not in prev or prev[k] != v or type(prev[k]) != type(v)}
        x = [k for k in prev if k not in st]
        if d: fr["d"] = d
        if x: fr["x"] = x
        if calls != pk: fr["c"] = calls
        if table != pn: fr["n"] = table
        prev, pk, pn = st, calls, table
        frames.append(fr)
    return {"frames": frames, "result": result(res), "error": err}

def fits(same, got, want, call):
    """For questions with several right answers: same is a check of (got, want, inputs)."""
    try:
        ns = namespace(); args = [result(eval(ast.unparse(a), ns)) for a in ast.parse(call, mode="eval").body.args]
        return bool(eval(same, ns)(got, want, *args))
    except Exception: return False

def equal(a, b):
    """The order inside a dict and the last digits of a fraction do not matter."""
    if isinstance(a, dict) and isinstance(b, dict) and "$m" in a and "$m" in b: return equal(sorted(a["$m"], key=repr), sorted(b["$m"], key=repr))
    if isinstance(a, list) and isinstance(b, list): return len(a) == len(b) and all(map(equal, a, b))
    if isinstance(a, float) or isinstance(b, float): return isinstance(a, (int, float)) and isinstance(b, (int, float)) and (a == b or abs(a - b) <= 1e-6 * max(1, abs(a), abs(b)))
    return a == b

CAP = 400000
def grade(code, tests, same=None, stop=False):
    """Run every test without tracing. A step cap stops endless loops and slow code. stop: not further than the first one that is too slow.
    Each answer: right or not, the result, the error, and what was printed if anything was."""
    out = []
    for call, want, *big in tests:
        if stop and out and str(out[-1][2]).startswith(("never", "too slow")): break
        ns = namespace(); said = io.StringIO()
        try:
            prog = compile(code, FILE, "exec")
            with contextlib.redirect_stdout(said):
                sys.settrace(capped())
                try: exec(prog, ns); got = result(eval(call, ns))
                finally: sys.settrace(None)
            out.append([equal(got, want) or bool(same) and fits(same, got, want, call), got, None])
        except BaseException as e:
            sys.settrace(None)
            out.append([False, None, ("too slow for an input this long. How often does each loop run?" if big else "never finishes. Does something move in every round of the loop?") if isinstance(e, TooLong) else type(e).__name__ + ": " + str(e) + line_of(e)])
        if said.tell(): out[-1].append(said.getvalue()[:2000].rstrip("\n"))
    return out
