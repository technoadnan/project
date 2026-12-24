/* Runs an exercise's pytest-style tests inside Pyodide, off the main thread.
 *
 * Messages in:  {id, files: {"path.py": "source", ...}}
 * Messages out: {type: "ready"} once Python is loaded,
 *               {type: "result", id, results: [...]} after each run,
 *               {type: "fatal", message} if Pyodide can't start.
 *
 * The page terminates and restarts this worker if a run hangs (for example
 * an infinite loop introduced while editing).
 */

const PYODIDE_URL = "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/";

const RUNNER = String.raw`
import ast, contextlib, io, json, linecache, os, re, shutil, sys, time, traceback, types

ROOT = "/bugbash"

# ---------------------------------------------------------------- pytest shim
class _Raises:
    def __init__(self, expected, match=None):
        self.expected = expected
        self.match = match
        self.value = None

    def __enter__(self):
        return self

    def __exit__(self, etype, value, tb):
        name = getattr(self.expected, "__name__", str(self.expected))
        if etype is None:
            raise AssertionError(f"DID NOT RAISE {name}")
        if not issubclass(etype, self.expected):
            return False
        if self.match is not None and not re.search(self.match, str(value)):
            raise AssertionError(f"Regex {self.match!r} did not match {str(value)!r}")
        self.value = value
        return True


def _fixture(fn=None, **_):
    return fn if fn is not None else (lambda f: f)


_pytest = types.ModuleType("pytest")
_pytest.raises = _Raises
_pytest.fixture = _fixture
sys.modules["pytest"] = _pytest

# ---------------------------------------------------- assertion introspection
_OPS = {
    ast.Eq: ("==", lambda a, b: a == b), ast.NotEq: ("!=", lambda a, b: a != b),
    ast.Lt: ("<", lambda a, b: a < b), ast.LtE: ("<=", lambda a, b: a <= b),
    ast.Gt: (">", lambda a, b: a > b), ast.GtE: (">=", lambda a, b: a >= b),
    ast.Is: ("is", lambda a, b: a is b), ast.IsNot: ("is not", lambda a, b: a is not b),
    ast.In: ("in", lambda a, b: a in b), ast.NotIn: ("not in", lambda a, b: a not in b),
}
_BY_SYMBOL = {sym: fn for sym, fn in _OPS.values()}


def _short(value, limit=400):
    if isinstance(value, (set, frozenset)) and value:
        try:
            text = "{" + ", ".join(repr(v) for v in sorted(value)) + "}"
        except TypeError:
            text = repr(value)
    else:
        text = repr(value)
    return text if len(text) <= limit else text[:limit] + " ..."


def _bb_cmp(left, right, op, src):
    if _BY_SYMBOL[op](left, right):
        return
    lines = [f"assert {src}", f"  left:  {_short(left)}", f"  right: {_short(right)}"]
    if op == "==":
        if isinstance(left, (list, tuple)) and isinstance(right, (list, tuple)):
            for i, (a, b) in enumerate(zip(left, right)):
                if a != b:
                    lines.append(f"  first difference at index {i}: {_short(a, 120)} != {_short(b, 120)}")
                    break
            else:
                if len(left) != len(right):
                    lines.append(f"  lengths differ: {len(left)} != {len(right)}")
        elif isinstance(left, (set, frozenset)) and isinstance(right, (set, frozenset)):
            if left - right:
                lines.append(f"  extra in left:   {_short(sorted(left - right, key=repr), 200)}")
            if right - left:
                lines.append(f"  missing in left: {_short(sorted(right - left, key=repr), 200)}")
        elif isinstance(left, dict) and isinstance(right, dict):
            diff = [k for k in set(left) | set(right) if left.get(k, object()) != right.get(k, object())]
            lines.append(f"  differing keys: {_short(sorted(diff, key=repr), 200)}")
    raise AssertionError("\n".join(lines))


def _bb_truthy(value, src):
    if not value:
        raise AssertionError(f"assert {src}\n  evaluated to: {_short(value)}")


class _Rewriter(ast.NodeTransformer):
    """Turn 'assert a == b' into a call that reports both sides on failure,
    like pytest's assertion rewriting (each side is evaluated once)."""

    def visit_Assert(self, node):
        if node.msg is not None:
            return node
        test, src = node.test, ast.unparse(node.test)
        if isinstance(test, ast.Compare) and len(test.ops) == 1 and type(test.ops[0]) in _OPS:
            symbol = _OPS[type(test.ops[0])][0]
            call = ast.Call(ast.Name("_bb_cmp", ast.Load()),
                            [test.left, test.comparators[0], ast.Constant(symbol), ast.Constant(src)], [])
        else:
            call = ast.Call(ast.Name("_bb_truthy", ast.Load()), [test, ast.Constant(src)], [])
        return ast.copy_location(ast.Expr(call), node)

# ------------------------------------------------------------------ the runner
def _rel(path):
    return os.path.relpath(path, ROOT) if path.startswith(ROOT) else path


def _frames(exc):
    out = []
    for fs in traceback.extract_tb(exc.__traceback__):
        if fs.filename.startswith(ROOT):
            out.append({"file": _rel(fs.filename), "line": fs.lineno, "func": fs.name, "code": (fs.line or "").strip()})
    return out


def _describe(exc):
    if isinstance(exc, AssertionError) and str(exc):
        return str(exc)
    if isinstance(exc, AssertionError):
        return "AssertionError"
    return f"{type(exc).__name__}: {exc}"


def _load(path, modname):
    with open(path) as f:
        source = f.read()
    tree = _Rewriter().visit(ast.parse(source, path))
    ast.fix_missing_locations(tree)
    module = types.ModuleType(modname)
    module.__file__ = path
    module._bb_cmp = _bb_cmp
    module._bb_truthy = _bb_truthy
    sys.modules[modname] = module
    exec(compile(tree, path, "exec"), module.__dict__)
    return module


def run_suite(files_json):
    files = json.loads(files_json)
    if os.path.exists(ROOT):
        shutil.rmtree(ROOT)
    for rel, text in files.items():
        path = os.path.join(ROOT, rel)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w") as f:
            f.write(text)

    # Forget modules from the previous run so edits are picked up.
    for name, module in list(sys.modules.items()):
        if (getattr(module, "__file__", None) or "").startswith(ROOT):
            del sys.modules[name]
    linecache.clearcache()
    if ROOT in sys.path:
        sys.path.remove(ROOT)
    sys.path.insert(0, ROOT)
    sys.setrecursionlimit(400)

    results = []
    for rel in sorted(files):
        base = os.path.basename(rel)
        if not (rel.startswith("tests/") and base.startswith("test_") and base.endswith(".py")):
            continue
        modname = "bugbash_" + base[:-3]
        try:
            module = _load(os.path.join(ROOT, rel), modname)
        except BaseException as exc:
            results.append({"file": rel, "name": "(importing " + rel + ")", "status": "error",
                            "message": _describe(exc), "frames": _frames(exc), "stdout": ""})
            continue
        for name, fn in list(vars(module).items()):
            if not (name.startswith("test_") and callable(fn) and getattr(fn, "__module__", None) == modname):
                continue
            out = io.StringIO()
            entry = {"file": rel, "name": name, "line": fn.__code__.co_firstlineno}
            started = time.perf_counter()
            try:
                with contextlib.redirect_stdout(out):
                    fn()
                entry["status"] = "passed"
            except BaseException as exc:
                entry["status"] = "failed"
                entry["message"] = _describe(exc)
                entry["frames"] = _frames(exc)
            entry["seconds"] = round(time.perf_counter() - started, 4)
            entry["stdout"] = out.getvalue()[-4000:]
            results.append(entry)
    return json.dumps(results)
`;

let pyodide = null;

async function boot() {
  try {
    importScripts(PYODIDE_URL + "pyodide.js");
    pyodide = await loadPyodide({ indexURL: PYODIDE_URL });
    pyodide.runPython(RUNNER);
    postMessage({ type: "ready" });
  } catch (err) {
    postMessage({ type: "fatal", message: String(err && err.message || err) });
  }
}

const booting = boot();

onmessage = async (event) => {
  const { id, files } = event.data;
  await booting;
  if (!pyodide) return;
  try {
    pyodide.globals.set("FILES_JSON", JSON.stringify(files));
    const json = pyodide.runPython("run_suite(FILES_JSON)");
    postMessage({ type: "result", id, results: JSON.parse(json) });
  } catch (err) {
    postMessage({ type: "result", id, error: String(err && err.message || err) });
  }
};
