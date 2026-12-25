"""Runs a project's tests, scripts and server for the page and for the build.

Every entry point takes plain data and returns plain data, so the browser
worker can pass JSON both ways.
"""

import builtins
import contextlib
import importlib
import io
import json
import linecache
import os
import random
import re
import runpy
import shlex
import shutil
import sys
import time
import traceback
import unittest

import microweb
import pytestlike
import racecheck

sys.modules["pytest"] = pytestlike.module
# A browser gives Python a smaller stack. With the usual limit of 1000, a function
# that keeps calling itself through sorted() or max() would crash Python instead
# of raising a RecursionError.
sys.setrecursionlimit(300)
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
        self.rows, self._started, self._printed = [], 0.0, 0

    def startTest(self, test):
        self._out = sys.stdout    # `_run_names` has put a StringIO there
        self._started, self._printed = time.perf_counter(), self._out.tell()
        racecheck.reset()
        super().startTest(test)

    def _add(self, test, status, err=None):
        method = getattr(test, "_testMethodName", str(test))
        cls = type(test)
        row = {"id": test.id(), "status": status, "seconds": round(time.perf_counter() - self._started, 4)}
        if hasattr(test, "row"):
            row.update(test.row)
        elif cls.__name__ == "_FailedTest":
            row.update(name=method, cls="", file=method.replace(".", "/") + ".py", title=f"Importing {method}", group="Import",
                       broken=True)
        else:
            row.update(name=method, cls=cls.__name__, file=cls.__module__.replace(".", "/") + ".py",
                       title=_doc(getattr(cls, method, None)) or _title(re.sub(r"^test_", "", method)),
                       group=_doc(cls) or _title(re.sub(r"(^Test|Tests?$)", "", cls.__name__)))
        if err is not None:
            row.update(_explain(err))
        printed = self._out.getvalue()[self._printed:]
        if printed:
            row["stdout"] = _clean(printed)[-4000:]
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


def _place(path):
    """Where a file is in its project, and whether it is one of the hidden tests."""
    top, _, rest = os.path.relpath(path, BASE).partition(os.sep)
    return rest, top == "grading"


def _explain(err):
    etype, value, tb = err
    if hasattr(value, "exceptions") is False and type(value).__name__ == "ImportError" and "Failed to import" in str(value):
        lines = [line for line in str(value).strip().split("\n") if line.strip()]
        message = lines[-1].strip() if lines else str(value)
    else:
        text = str(value).strip()
        # Like pytest, which leaves out the name of the error in front of "assert ...".
        message = text if etype is AssertionError and text.startswith("assert ") else f"{etype.__name__}: {text}" if text else etype.__name__
    frames = []
    for fs in traceback.extract_tb(tb):
        if fs.filename.startswith(BASE + os.sep):
            file, secret = _place(fs.filename)
            frames.append({"file": file, "line": fs.lineno, "func": fs.name, "code": (fs.line or "").strip(), "hidden": secret})
    if issubclass(etype, SyntaxError) and (value.filename or "").startswith(BASE + os.sep):
        file, secret = _place(value.filename)
        frames.append({"file": file, "line": value.lineno, "func": "", "code": (value.text or "").strip(), "hidden": secret})
    if len(frames) > 12:    # a function that never stopped calling itself
        frames = [*frames[:4], {**frames[-4], "skipped": len(frames) - 8}, *frames[-3:]]
    return {"message": message[:3000], "frames": frames}


def _suite(names, strict=False):
    """A name is a module, or a test in it: "test_cart.CartTests.test_add" or "tests.test_cards::test_ten".
    Code that can't be read counts as one failed test, or raises its error if this is `strict`."""
    suite = unittest.TestSuite()
    for name in names:
        try:
            tests = pytestlike.collect(name)
            if tests is None:
                tests = unittest.TestLoader().loadTestsFromName(name.replace("::", "."))
        except pytestlike.LookupFailed:
            raise
        except Exception as error:
            if strict and not isinstance(error, ImportError):
                raise
            tests = [pytestlike.Broken(name.partition("::")[0], error)]
        suite.addTests(tests)
    return suite


def _each(suite):
    for test in suite:
        if isinstance(test, unittest.TestSuite):
            yield from _each(test)
        else:
            yield test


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


def _run_names(names, verbosity=1, style="unittest", flags="", only=None, strict=False):
    """`flags` are the letters after `pytest -`, and `only` decides by its id whether a test runs."""
    stream, out = io.StringIO(), io.StringIO()
    runner = unittest.TextTestRunner(stream=stream, verbosity=verbosity, resultclass=_Result, failfast="x" in flags)
    started = time.perf_counter()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
        suite = _suite(names, strict)
        result = runner.run(unittest.TestSuite(t for t in _each(suite) if only(t.id())) if only else suite)
    rows = _merge(result.rows)
    text = pytestlike.report(rows, time.perf_counter() - started, flags) if style == "pytest" else stream.getvalue()
    return {"tests": rows, "text": _clean(text), "stdout": _clean(out.getvalue())[-8000:],
            "ok": bool(rows) and all(r["status"] in ("passed", "skipped") for r in rows)}


def test_modules(files):
    return sorted(p[:-3].replace("/", ".") for p in files
                  if re.search(r"(^|/)test_\w+\.py$", p) and os.path.basename(p) != "test_client.py")


def run_tests(slug, files, names=None, verbosity=1, style="unittest", flags="", only=None):
    """The project's own (visible) test files."""
    with workspace(slug, files):
        return _run_names(names or test_modules(files), verbosity, style, flags, only)


def run_hidden(slug, files, hidden, visible=()):
    """The hidden tests, after the visible ones that are named."""
    with workspace(slug, files, extra=hidden):
        return _run_names([*visible, *sorted(p[:-3] for p in hidden if p.startswith("test_"))], strict=True)


def _outcome(code, out):
    return {"code": code, "output": _clean(out.getvalue())[-20000:]}


def _words(text):
    """The rule of `pytest -k`: words with `and`, `or`, `not` and brackets."""
    if not re.fullmatch(r"[\w\s()]+", text):
        raise ValueError(f"Wrong expression passed to '-k': {text}")
    logic = {"and", "or", "not"}

    def only(test):
        says = re.sub(r"\w+", lambda m: m[0] if m[0] in logic else str(m[0].lower() in test.lower()), text)
        return bool(eval(says, {}))    # nothing but True, False, brackets and the three words
    try:
        only("")
    except SyntaxError:
        raise ValueError(f"Wrong expression passed to '-k': {text}") from None
    return only


def _pytest(slug, files, args):
    """python -m pytest [-v] [-q] [-x] [-k WORDS] [FILE[::TEST] ...]"""
    names, flags, only, rest = [], "", None, list(args)
    while rest:
        arg = rest.pop(0)
        if arg == "-k" and rest:
            try:
                only = _words(rest.pop(0))
            except ValueError as error:
                return {"code": 4, "output": f"ERROR: {error}\n"}
        elif re.fullmatch(r"-[vqxsl]+|--(verbose|quiet|exitfirst)", arg):
            flags += arg.strip("-")[0] if arg.startswith("--") else arg[1:]
        elif arg.startswith("--tb"):
            continue
        elif arg.startswith("-"):
            return {"code": 4, "output": f"ERROR: this terminal doesn't know {arg}. Try: pytest [-v] [-x] [-k WORD] [FILE[::TEST]]\n"}
        else:
            place, _, test = arg.partition("::")
            place = os.path.normpath(place)
            inside = [m for m in test_modules(files) if place == "." or m.startswith(place.replace("/", ".") + ".")]
            if place in files and place.endswith(".py"):
                names.append(place[:-3].replace("/", ".") + (f"::{test}" if test else ""))
            elif inside:
                names += inside
            else:
                return {"code": 4, "output": f"ERROR: file or directory not found: {arg}\n"}
    try:
        result = run_tests(slug, files, names or None, 1, "pytest", flags, only)
    except (pytestlike.LookupFailed, AttributeError) as error:
        return {"code": 4, "output": f"ERROR: {error}\n"}
    return {"code": 0 if result["ok"] else 1, "output": result["text"], "tests": result["tests"]}


def _unittest(slug, files, args):
    """python -m unittest [-v] [NAME ...]"""
    names = [a[:-3].replace("/", ".") if a.endswith(".py") else a for a in args if not a.startswith("-") and a != "discover"]
    result = run_tests(slug, files, names or None, 2 if "-v" in args else 1)
    return {"code": 0 if result["ok"] else 1, "output": result["stdout"] + result["text"], "tests": result["tests"]}


class _Waiting(BaseException):
    """A script asks for a line that nobody has typed yet."""


def _keyboard(typed):
    """An `input` that answers with the lines typed so far. A script that needs another one is stopped,
    and starts from the beginning once it is there. That looks the same, and nobody has to wait."""
    lines = iter(typed)

    def ask(prompt=""):
        print(prompt, end="")
        line = next(lines, None)
        if line is None:
            raise _Waiting
        print(line)
        return line
    return ask


def run_script(slug, files, argv, typed=(), seed=None):
    """python file.py args...  |  python -c "code"  |  python -m unittest ...  |  python -m pytest ..."""
    if argv[:1] == ["-m"]:
        tool = {"unittest": _unittest, "pytest": _pytest}.get("".join(argv[1:2]))
        if tool is None:
            return {"code": 1, "output": f"python: only -m pytest and -m unittest are available here, not {' '.join(argv[1:2])}\n"}
        return tool(slug, files, argv[2:])

    out = io.StringIO()
    with workspace(slug, files) as root, contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
        code = 0
        old_argv, old_input = sys.argv, builtins.input
        builtins.input = _keyboard(typed)
        random.seed(seed)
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
        except _Waiting:
            return {**_outcome(0, out), "waiting": True}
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
            sys.argv, builtins.input = old_argv, old_input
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
