"""Runs a project's tests, scripts and server for the page and for the build.

Every entry point takes plain data and returns plain data, so the browser
worker can pass JSON both ways.
"""

import contextlib
import importlib
import io
import json
import linecache
import os
import re
import runpy
import shlex
import shutil
import sys
import time
import traceback
import unittest

import microweb
import racecheck

BASE = "/workspace"
_state = {"root": None, "served": None, "app": None}


def _write(folder, files):
    for rel, text in files.items():
        path = os.path.join(folder, rel)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8", newline="") as f:
            f.write(text)


def _forget_modules():
    """Drop modules loaded from a workspace so that edits are picked up."""
    for name, module in list(sys.modules.items()):
        where = [getattr(module, "__file__", None) or "", *map(str, getattr(module, "__path__", None) or ())]
        if any(path.startswith(BASE + os.sep) for path in where):
            del sys.modules[name]
    linecache.clearcache()
    importlib.invalidate_caches()


@contextlib.contextmanager
def workspace(slug, files, extra=None):
    """A fresh copy of the project on disk, importable, as the current folder."""
    root = os.path.join(BASE, slug)
    if os.path.exists(root):
        for folder, _, names in os.walk(root):
            os.chmod(folder, 0o755)
        shutil.rmtree(root)
    os.makedirs(root)
    _write(root, files)
    hidden = None
    if extra is not None:
        hidden = os.path.join(BASE, "grading")
        shutil.rmtree(hidden, ignore_errors=True)
        _write(hidden, extra)
    _forget_modules()
    racecheck.reset()
    racecheck.set_scope(root)
    before, path = os.getcwd(), list(sys.path)
    sys.path[:0] = [root] + ([hidden] if hidden else [])
    os.chdir(root)
    try:
        yield root
    finally:
        os.chdir(before)
        sys.path[:] = path
        racecheck.reset()


def _title(name):
    words = re.sub(r"(?<=[a-z0-9])(?=[A-Z])", " ", name).replace("_", " ").strip()
    return words[:1].upper() + words[1:]


def _doc(obj):
    doc = (getattr(obj, "__doc__", None) or "").strip()
    return doc.split("\n")[0].rstrip(".") if doc else ""


class _Result(unittest.TextTestResult):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.rows, self._started = [], 0.0

    def startTest(self, test):
        self._started = time.perf_counter()
        racecheck.reset()
        super().startTest(test)

    def _add(self, test, status, err=None):
        method = getattr(test, "_testMethodName", str(test))
        cls = type(test)
        row = {
            "id": test.id(), "name": method, "cls": cls.__name__, "file": cls.__module__.replace(".", "/") + ".py",
            "title": _doc(getattr(cls, method, None)) or _title(re.sub(r"^test_", "", method)),
            "group": _doc(cls) or _title(re.sub(r"(^Test|Tests?$)", "", cls.__name__)),
            "status": status, "seconds": round(time.perf_counter() - self._started, 4),
        }
        if cls.__name__ == "_FailedTest":
            row.update(name=method, file=method.replace(".", "/") + ".py", title=f"Importing {method}", group="Import",
                       cls="", broken=True)
        if err is not None:
            row.update(_explain(err))
        self.rows.append(row)

    def addSuccess(self, test):
        super().addSuccess(test)
        self._add(test, "passed")

    def addFailure(self, test, err):
        super().addFailure(test, err)
        self._add(test, "failed", err)

    def addError(self, test, err):
        super().addError(test, err)
        self._add(test, "error", err)

    def addSkip(self, test, reason):
        super().addSkip(test, reason)
        self._add(test, "skipped")

    def addSubTest(self, test, subtest, err):
        super().addSubTest(test, subtest, err)
        if err is not None:
            self._add(test, "failed" if issubclass(err[0], test.failureException) else "error", err)


def _explain(err):
    etype, value, tb = err
    if hasattr(value, "exceptions") is False and type(value).__name__ == "ImportError" and "Failed to import" in str(value):
        lines = [line for line in str(value).strip().split("\n") if line.strip()]
        message = lines[-1].strip() if lines else str(value)
    else:
        text = str(value).strip()
        message = f"{etype.__name__}: {text}" if text else etype.__name__
    frames = []
    for fs in traceback.extract_tb(tb):
        if fs.filename.startswith(BASE + os.sep):
            rel = os.path.relpath(fs.filename, BASE)
            top, _, rest = rel.partition(os.sep)
            frames.append({"file": rest, "line": fs.lineno, "func": fs.name, "code": (fs.line or "").strip(),
                           "hidden": top == "grading"})
    if etype.__name__ in ("SyntaxError", "IndentationError", "TabError") and getattr(value, "filename", None):
        frames.append({"file": os.path.basename(value.filename), "line": value.lineno, "func": "", "hidden": False,
                       "code": (value.text or "").strip()})
    return {"message": message[:3000], "frames": frames}


def _suite(names):
    suite = unittest.TestSuite()
    for name in names:
        suite.addTests(unittest.TestLoader().loadTestsFromName(name))
    return suite


def _merge(rows):
    """One row per test: a failing subtest makes the whole test fail."""
    merged = {}
    for row in rows:
        old = merged.get(row["id"])
        if old is None or (old["status"] == "passed" and row["status"] != "passed"):
            merged[row["id"]] = row
    return list(merged.values())


def _clean(text):
    return text.replace(BASE + os.sep + "grading" + os.sep, "").replace(BASE + os.sep, "/workspace/")


def _run_names(names, verbosity=1):
    stream, out = io.StringIO(), io.StringIO()
    runner = unittest.TextTestRunner(stream=stream, verbosity=verbosity, resultclass=_Result)
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
        result = runner.run(_suite(names))
    rows = _merge(result.rows)
    return {"tests": rows, "text": _clean(stream.getvalue()), "stdout": _clean(out.getvalue())[-8000:],
            "ok": bool(rows) and all(r["status"] in ("passed", "skipped") for r in rows)}


def test_modules(files):
    return sorted(p[:-3].replace("/", ".") for p in files
                  if re.search(r"(^|/)test_\w+\.py$", p) and os.path.basename(p) != "test_client.py")


def run_tests(slug, files, names=None, verbosity=1):
    """The project's own (visible) test files."""
    with workspace(slug, files):
        return _run_names(names or test_modules(files), verbosity)


def run_hidden(slug, files, hidden):
    with workspace(slug, files, extra=hidden):
        return _run_names(sorted(p[:-3] for p in hidden if p.startswith("test_")))


def _outcome(code, out):
    return {"code": code, "output": _clean(out.getvalue())[-20000:]}


def run_script(slug, files, argv):
    """python file.py args...  |  python -c "code"  |  python -m unittest ..."""
    if argv[:1] == ["-m"]:
        if argv[1:2] != ["unittest"]:
            return {"code": 1, "output": f"python: only -m unittest is available here, not {' '.join(argv[1:2])}\n"}
        rest = argv[2:]
        names = [a[:-3] if a.endswith(".py") else a for a in rest if not a.startswith("-") and a != "discover"]
        result = run_tests(slug, files, names or None, 2 if "-v" in rest else 1)
        return {"code": 0 if result["ok"] else 1, "output": result["stdout"] + result["text"], "tests": result["tests"]}

    out = io.StringIO()
    with workspace(slug, files) as root, contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
        code = 0
        old_argv = sys.argv
        try:
            if argv[:1] == ["-c"]:
                sys.argv = ["-c"] + argv[2:]
                exec(compile(argv[1] if len(argv) > 1 else "", "<string>", "exec"), {"__name__": "__main__"})
            elif argv:
                sys.argv = list(argv)
                target = os.path.join(root, argv[0])
                if not os.path.exists(target):
                    print(f"python: can't open file '{argv[0]}': No such file or directory")
                    return _outcome(2, out)
                microweb.running = None
                runpy.run_path(target, run_name="__main__")
                if microweb.running is not None:
                    _state.update(app=microweb.running, served=json.dumps(files, sort_keys=True))
            else:
                print("python: interactive mode isn't available here. Try: python -c \"print(1)\"")
        except SystemExit as exc:
            code = exc.code if isinstance(exc.code, int) else 0 if exc.code is None else 1
            if isinstance(exc.code, str):
                print(exc.code)
        except BaseException as exc:
            code = 1
            tb = exc.__traceback__
            while tb and not tb.tb_frame.f_code.co_filename.startswith((BASE, "<string>")):
                tb = tb.tb_next
            traceback.print_exception(type(exc), exc, tb)
        finally:
            sys.argv = old_argv
    return _outcome(code, out)


def http(slug, files, method, url, headers=None, body=""):
    """What curl does in the page's terminal. Starts or reloads the server
    when needed; an in-memory service forgets its data on a reload."""
    note = ""
    stamp = json.dumps(files, sort_keys=True)
    if _state["app"] is None or _state["served"] != stamp:
        note = " * Reloading server.py (code changed)\n" if _state["app"] is not None else " * Starting server.py\n"
        started = run_script(slug, files, ["server.py"])
        if started["code"] or _state["app"] is None:
            _state["app"] = None
            return {"code": 7, "output": note + started["output"] + "curl: (7) Failed to connect: server.py did not start\n"}
    out = io.StringIO()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
        response = _state["app"].handle(microweb.Request(method, url, headers, body))
    text = response.text
    try:
        text = json.dumps(json.loads(text), indent=2) if text else ""
    except ValueError:
        pass
    return {"code": 0, "status": response.status, "headers": dict(response.headers), "body": text,
            "output": note + _clean(out.getvalue())}


def own_tests(slug, files, starter, names):
    """Runs the learner's own test files on their code and on the starter.
    A test that passes now and failed before is a regression test that works."""
    now = run_tests(slug, files, names)["tests"]
    before = {}
    old = {**starter, **{n.replace(".", "/") + ".py": files[n.replace(".", "/") + ".py"] for n in names}}
    for row in run_tests(slug, old, names)["tests"]:
        before[row["id"]] = row
    rows = []
    for row in now:
        was = before.get(row["id"])
        catches = (row["status"] == "passed" and was is not None and was["status"] in ("failed", "error")
                   and "NotImplementedError" not in was.get("message", ""))
        rows.append({"id": row["id"], "title": row["title"], "name": row["name"], "file": row["file"],
                     "status": row["status"], "catches": catches})
    return rows


def syntax_error(text, name="file.py"):
    try:
        compile(text, name, "exec", dont_inherit=True)
        return None
    except SyntaxError as exc:
        return {"line": exc.lineno, "message": exc.msg}


def split(command):
    try:
        return shlex.split(command)
    except ValueError as exc:
        return {"error": str(exc)}


def call(name, payload):
    """JSON in, JSON out: the only function the worker uses."""
    args = json.loads(payload)
    if name == "quality":
        import quality
        return json.dumps(quality.grade(**args))
    if name == "practice":
        import practice
        return json.dumps(practice.run(**args))
    return json.dumps(globals()[name](**args))


sys.dont_write_bytecode = True
