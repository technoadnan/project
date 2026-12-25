"""Runs tests that are written for pytest, without pytest.

Loading pytest would make the page wait, so this is the part of it that small
projects use: plain functions with `assert`, `raises`, `approx`, fixtures,
`parametrize` and the marks for skipping. `runner.py` puts it where
`import pytest` finds it, and `tools/build.py` compares its results with the
ones of the real pytest.
"""

import ast
import collections
import inspect
import io
import itertools
import math
import os
import pathlib
import pkgutil
import re
import shutil
import sys
import tempfile
import types
import unittest
import unittest.mock

__unittest = True    # unittest leaves the frames of this file out of a traceback


class Failed(AssertionError):
    """A test that failed without an `assert`."""


class LookupFailed(LookupError):
    """There is no such test or fixture."""


def fail(reason=""):
    raise Failed(reason)


def skip(reason=""):
    raise unittest.SkipTest(reason)


# ------------------------------------------------------------ raises, approx
class _Raises:
    """`with raises(Error) as info:`, and then `info.value` is the error."""

    def __init__(self, expected, pattern):
        self.expected, self.pattern = expected, pattern
        self.type = self.value = None

    def __enter__(self):
        return self

    def __exit__(self, kind, value, tb):
        if kind is None:
            many = isinstance(self.expected, tuple)
            names = ", ".join(e.__name__ for e in (self.expected if many else (self.expected,)))
            fail("DID NOT RAISE " + (f"any of ({names})" if many else names))
        if not issubclass(kind, self.expected):
            return False
        self.type, self.value = kind, value
        if self.pattern is not None:
            self.match(self.pattern)
        return True

    def match(self, pattern):
        if not re.search(pattern, str(self.value)):
            raise AssertionError(f"Regex pattern did not match.\n  Expected regex: {pattern!r}\n"
                                 f"  Actual message: {str(self.value)!r}")
        return True


def raises(expected, *call, match=None, **kwargs):
    check = _Raises(expected, match)
    if not call:
        return check
    with check:
        call[0](*call[1:], **kwargs)
    return check


class approx:
    """Equal to a number, or to a list or dict of numbers, apart from the tiny errors of floats."""

    __hash__ = None

    def __init__(self, expected, rel=None, abs=None):
        self.expected, self.rel, self.abs = expected, rel, abs

    def _room(self, number):
        if self.rel is None and self.abs is not None:
            return self.abs
        return max((1e-6 if self.rel is None else self.rel) * math.fabs(number), self.abs or 1e-12)

    def _close(self, a, b):
        numbers = all(isinstance(x, (int, float)) and not isinstance(x, bool) for x in (a, b))
        return a == b or (numbers and math.isfinite(b) and math.fabs(a - b) <= self._room(b))

    def __eq__(self, other):
        want = self.expected
        if isinstance(want, dict):
            return isinstance(other, dict) and want.keys() == other.keys() and all(self._close(other[k], want[k]) for k in want)
        if isinstance(want, (list, tuple)):
            return isinstance(other, (list, tuple)) and len(other) == len(want) and all(map(self._close, other, want))
        return self._close(other, want)

    def __repr__(self):
        if isinstance(self.expected, (int, float)):
            return f"{self.expected} ± {self._room(self.expected):.1e}"
        return f"approx({self.expected!r})"


# --------------------------------------------------------- fixtures and marks
class _Fixture:
    def __init__(self, fn, scope="function", params=None, autouse=False, ids=None, name=None):
        if params is not None:
            raise NotImplementedError("fixture(params=...) isn't available here. Use @pytest.mark.parametrize.")
        self.fn, self.scope, self.autouse, self.name = fn, scope, autouse, name or fn.__name__

    def __call__(self, *args, **kwargs):
        fail(f'Fixture "{self.name}" called directly. Name it as an argument of the test instead.')


def fixture(fn=None, **options):
    return _Fixture(fn, **options) if fn is not None else lambda function: _Fixture(function, **options)


@fixture
def tmp_path():
    folder = tempfile.mkdtemp()
    yield pathlib.Path(folder)
    shutil.rmtree(folder, ignore_errors=True)


@fixture
def capsys():
    before = sys.stdout, sys.stderr
    sys.stdout, sys.stderr = streams = io.StringIO(), io.StringIO()

    def readouterr():
        texts = [stream.getvalue() for stream in streams]
        for stream in streams:
            stream.seek(0)
            stream.truncate()
        return Captured(*texts)

    yield types.SimpleNamespace(readouterr=readouterr)
    sys.stdout, sys.stderr = before


Captured = collections.namedtuple("Captured", "out err")
_MISSING = object()


class _Patches:
    """Changes attributes, items and environment variables, and puts them back."""

    def __init__(self):
        self._undo = []

    def setattr(self, target, name, value=_MISSING, raising=True):
        if value is _MISSING:
            path, value = target, name
            path, _, name = path.rpartition(".")
            target = pkgutil.resolve_name(path)
        old = getattr(target, name, _MISSING)
        if raising and old is _MISSING:
            raise AttributeError(f"{target!r} has no attribute {name!r}")
        own = vars(target).get(name, _MISSING) if inspect.isclass(target) else old
        self._undo.append(lambda: delattr(target, name) if own is _MISSING else setattr(target, name, own))
        setattr(target, name, value)

    def delattr(self, target, name, raising=True):
        if raising or hasattr(target, name):
            old = getattr(target, name)
            self._undo.append(lambda: setattr(target, name, old))
            delattr(target, name)

    def setitem(self, mapping, key, value):
        old = mapping.get(key, _MISSING)
        self._undo.append(lambda: mapping.pop(key, None) if old is _MISSING else mapping.__setitem__(key, old))
        mapping[key] = value

    def delitem(self, mapping, key, raising=True):
        if raising or key in mapping:
            old = mapping[key]
            self._undo.append(lambda: mapping.__setitem__(key, old))
            del mapping[key]

    def setenv(self, name, value, prepend=None):
        self.setitem(os.environ, name, f"{value}{prepend}{os.environ[name]}" if prepend and name in os.environ else str(value))

    def delenv(self, name, raising=True):
        self.delitem(os.environ, name, raising)

    def chdir(self, path):
        before = os.getcwd()
        self._undo.append(lambda: os.chdir(before))
        os.chdir(path)

    def syspath_prepend(self, path):
        before = list(sys.path)
        self._undo.append(lambda: sys.path.__setitem__(slice(None), before))
        sys.path.insert(0, str(path))

    def undo(self):
        while self._undo:
            self._undo.pop()()


@fixture
def monkeypatch():
    patches = _Patches()
    yield patches
    patches.undo()


BUILT_IN = {f.name: f for f in (tmp_path, capsys, monkeypatch)}


class _Mark:
    def __init__(self, name, args=(), kwargs=None):
        self.name, self.args, self.kwargs = name, args, kwargs or {}

    def __call__(self, *args, **kwargs):
        if len(args) == 1 and not kwargs and (inspect.isfunction(args[0]) or inspect.isclass(args[0])):
            args[0].pytestmark = [*getattr(args[0], "pytestmark", ()), self]
            return args[0]
        return _Mark(self.name, self.args + args, {**self.kwargs, **kwargs})


class _Marks:
    def __getattr__(self, name):
        return _Mark(name)


mark = _Marks()
_Param = collections.namedtuple("_Param", "values id marks")


def param(*values, id=None, marks=()):
    return _Param(values, id, tuple(marks) if isinstance(marks, (list, tuple)) else (marks,))


def _label(value, name, number):
    if isinstance(value, str):
        return value
    if value is None or isinstance(value, (bool, int, float)):
        return str(value)
    return getattr(value, "__name__", None) or f"{name}{number}"


def _sets(argnames, argvalues, ids=None, **_):
    """The sets of arguments of one `parametrize`, as (label, arguments, marks)."""
    names = [n.strip() for n in argnames.split(",") if n.strip()] if isinstance(argnames, str) else list(argnames)
    found = []
    for i, entry in enumerate(argvalues):
        given = entry if isinstance(entry, _Param) else _Param((entry,) if len(names) == 1 else tuple(entry), None, ())
        if len(given.values) != len(names):
            raise ValueError(f"parametrize names {len(names)} arguments ({', '.join(names)}), but set {i + 1} has {len(given.values)} values")
        own = ids(entry) if callable(ids) else list(ids)[i] if ids else None
        label = given.id or own or "-".join(_label(v, n, i) for v, n in zip(given.values, names))
        found.append((str(label), dict(zip(names, given.values)), given.marks))
    return found


def _versions(name, marks):
    """Every (name, arguments, marks) that a test runs with."""
    tables = [_sets(*m.args, **m.kwargs) for m in marks if m.name == "parametrize"]
    if not tables:
        return [(name, {}, marks)]
    rows = [("-".join(label for label, _, _ in row), {k: v for _, values, _ in row for k, v in values.items()},
             marks + [m for _, _, extra in row for m in extra]) for row in itertools.product(*tables)]
    count, seen, versions = collections.Counter(label for label, _, _ in rows), collections.Counter(), []
    for label, values, all_marks in rows:
        if count[label] > 1:
            seen[label] += 1
            label += ("_" if label[-1:].isdigit() else "") + str(seen[label] - 1)
        versions.append((f"{name}[{label}]", values, all_marks))
    return versions


# --------------------------------------------- assert that shows both sides
_OPS = {
    ast.Eq: ("==", lambda a, b: a == b), ast.NotEq: ("!=", lambda a, b: a != b),
    ast.Lt: ("<", lambda a, b: a < b), ast.LtE: ("<=", lambda a, b: a <= b),
    ast.Gt: (">", lambda a, b: a > b), ast.GtE: (">=", lambda a, b: a >= b),
    ast.Is: ("is", lambda a, b: a is b), ast.IsNot: ("is not", lambda a, b: a is not b),
    ast.In: ("in", lambda a, b: a in b), ast.NotIn: ("not in", lambda a, b: a not in b),
}
_CHECKS = dict(_OPS.values())


def _show(value, limit=400):
    text = repr(value)
    if isinstance(value, (set, frozenset)) and value:
        try:
            text = "{" + ", ".join(map(repr, sorted(value))) + "}"
        except TypeError:
            pass
    return text if len(text) <= limit else text[:limit] + " ..."


def _difference(left, right):
    """One more line about two things that should be equal."""
    if isinstance(left, (list, tuple)) and isinstance(right, (list, tuple)):
        for i, (a, b) in enumerate(zip(left, right)):
            if a != b:
                return [f"  first difference at index {i}: {_show(a, 120)} != {_show(b, 120)}"]
        return [f"  lengths differ: {len(left)} != {len(right)}"] if len(left) != len(right) else []
    if isinstance(left, (set, frozenset)) and isinstance(right, (set, frozenset)):
        return ([f"  extra in left:   {_show(sorted(left - right, key=repr), 200)}"] if left - right else []) + \
               ([f"  missing in left: {_show(sorted(right - left, key=repr), 200)}"] if right - left else [])
    if isinstance(left, dict) and isinstance(right, dict):
        differing = [k for k in {**left, **right} if left.get(k, _MISSING) != right.get(k, _MISSING)]
        return [f"  differing keys: {_show(sorted(differing, key=repr), 200)}"]
    return []


def _text(lines, message):
    text = "\n".join(lines)
    return f"{message()}\n{text}" if message else text


def _compare(left, right, symbol, source, message=None):
    if not _CHECKS[symbol](left, right):
        lines = [f"assert {source}", f"  left:  {_show(left)}", f"  right: {_show(right)}"]
        raise AssertionError(_text(lines + (_difference(left, right) if symbol == "==" else []), message))


def _truth(value, source, message=None):
    if not value:
        raise AssertionError(_text([f"assert {source}", f"  evaluated to: {_show(value)}"], message))


class _Rewriter(ast.NodeTransformer):
    """Turns `assert a == b` into a call that tells both sides when it fails.
    Each side is still evaluated once."""

    def __init__(self, source):
        self.source = source

    def visit_Assert(self, node):
        parts = node.test.values if isinstance(node.test, ast.BoolOp) and isinstance(node.test.op, ast.And) else [node.test]
        return [ast.copy_location(ast.Expr(self.check(part, node.msg)), node) for part in parts]

    def check(self, test, message):
        text = ast.get_source_segment(self.source, test) or ""
        text = ast.unparse(test) if "\n" in text or not text else text
        more = [ast.Lambda(ast.arguments([], [], None, [], [], None, []), message)] if message is not None else []
        if isinstance(test, ast.Compare) and len(test.ops) == 1:
            symbol = _OPS[type(test.ops[0])][0]
            return ast.Call(ast.Name("@compare", ast.Load()), [test.left, test.comparators[0], ast.Constant(symbol), ast.Constant(text), *more], [])
        return ast.Call(ast.Name("@truth", ast.Load()), [test, ast.Constant(text), *more], [])


# ---------------------------------------------------------------- collecting
def _load(name, path):
    """Imports a file with its asserts rewritten."""
    if name in sys.modules:
        return sys.modules[name]
    with open(path, encoding="utf-8") as f:
        source = f.read()
    tree = ast.fix_missing_locations(_Rewriter(source).visit(ast.parse(source, path)))
    module = types.ModuleType(name)
    vars(module).update({"__file__": path, "@compare": _compare, "@truth": _truth})
    sys.modules[name] = module
    try:
        exec(compile(tree, path, "exec", dont_inherit=True), vars(module))
    except BaseException:
        del sys.modules[name]
        raise
    return module


def _is_group(cls):
    return inspect.isclass(cls) and cls.__name__.startswith("Test") and "__init__" not in vars(cls) and not issubclass(cls, unittest.TestCase)


def _for_pytest(tree):
    """Does a file have tests that unittest wouldn't find?"""
    return any(isinstance(n, ast.FunctionDef) and n.name.startswith("test") for n in tree.body) or \
        any(isinstance(n, ast.ClassDef) and n.name.startswith("Test") and not any("TestCase" in ast.unparse(b) for b in n.bases) for n in tree.body)


def _find(name):
    for folder in sys.path:
        path = os.path.join(folder, *name.split(".")) + ".py"
        if os.path.isfile(path):
            return folder, path
    return None, None


def _conftests(root, folder):
    """The conftest.py files that count for a folder, the outermost first."""
    inner = os.path.relpath(folder, root).split(os.sep)
    for n in range(len(inner) + 1):
        place = [part for part in inner[:n] if part != "."]
        path = os.path.join(root, *place, "conftest.py")
        if os.path.isfile(path):
            yield ".".join([*place, "conftest"]), path


def _fixtures(names):
    return {f.name: f for f in names.values() if isinstance(f, _Fixture)}


class Broken(unittest.TestCase):
    """Stands for a file that can't be imported, and says why."""

    def __init__(self, name, error):
        super().__init__()
        self.row = {"name": name, "cls": "", "file": name.replace(".", "/") + ".py", "title": f"Importing {name}",
                    "group": "Import", "broken": True}
        self.name, self.error = name, error

    def id(self):
        return self.name

    __str__ = id

    def runTest(self):
        raise self.error


class Function(unittest.TestCase):
    """One test function, in a shape that unittest can run."""

    fixtures, shared = {}, {}    # replaced for every file

    def __init__(self, fn, name, owner, values, marks):
        super().__init__()
        self.fn, self.name, self.owner, self.values, self.marks = fn, name, owner, dict(values), marks
        self._testMethodDoc = fn.__doc__
        doc = (fn.__doc__ or "").strip().split("\n")[0].rstrip(".")
        words = re.sub(r"^test_?", "", name.split("[")[0]).replace("_", " ").strip()
        self.row = {"name": name, "cls": owner.__name__ if owner else "", "file": type(self).__module__.replace(".", "/") + ".py",
                    "title": (doc or words[:1].upper() + words[1:]) + (name[len(name.split("[")[0]):] if "[" in name else ""),
                    "group": owner.__name__ if owner else ""}

    def id(self):
        return ".".join(filter(None, [type(self).__module__, self.owner and self.owner.__name__, self.name]))

    def __str__(self):
        return f"{self.name} ({type(self).__module__})"

    def _wanted(self, fn):
        names = [p.name for p in inspect.signature(fn).parameters.values()
                 if p.default is p.empty and p.kind in (p.POSITIONAL_OR_KEYWORD, p.KEYWORD_ONLY)]
        mocks = [p for p in getattr(fn, "patchings", ()) if p.attribute_name is None and p.new is unittest.mock.DEFAULT]
        return names[len(mocks):]

    def _value(self, name):
        if name in self.values:
            return self.values[name]
        if name in self.shared:
            return self.shared[name]
        found = self.fixtures.get(name) or BUILT_IN.get(name)
        if found is None:
            raise LookupFailed(f"fixture '{name}' not found")
        fn = found.fn if self.instance is None or name not in self.own else found.fn.__get__(self.instance)
        value = fn(**{n: self._value(n) for n in self._wanted(fn)})
        wide = found.scope != "function"
        if inspect.isgenerator(value):
            steps, value = value, next(value)
            (type(self).addClassCleanup if wide else self.addCleanup)(next, steps, None)
        (self.shared if wide else self.values)[name] = value
        return value

    def runTest(self):
        for m in self.marks:
            if m.name == "skip" or (m.name == "skipif" and m.args and m.args[0]):
                self.skipTest(m.kwargs.get("reason", ""))
        self.instance = self.owner() if self.owner else None
        self.own = _fixtures(_members(self.owner)) if self.owner else {}
        self.fixtures = {**self.fixtures, **self.own}
        if hasattr(self.instance, "teardown_method"):
            self.addCleanup(lambda: _with_or_without(self.instance.teardown_method, self.fn))
        if hasattr(self.instance, "setup_method"):
            _with_or_without(self.instance.setup_method, self.fn)
        for f in self.fixtures.values():
            if f.autouse:
                self._value(f.name)
        fn = self.fn.__get__(self.instance) if self.owner else self.fn
        if inspect.iscoroutinefunction(fn):
            fail("async def functions are not natively supported.")
        arguments = {name: self._value(name) for name in self._wanted(fn)}
        if not any(m.name == "xfail" for m in self.marks):
            return fn(**arguments)
        try:
            fn(**arguments)
        except Exception:
            self.skipTest("expected to fail")


def _with_or_without(method, argument):
    return method(argument) if inspect.signature(method).parameters else method()


def _members(cls):
    """What a class and its parents define, in the order in which it is written."""
    found = {}
    for parent in reversed(cls.__mro__):
        found.update(vars(parent))
    return found


def _tests(module, kind):
    """All tests of a module in the order in which they are written."""
    marks = getattr(module, "pytestmark", [])
    marks = list(marks) if isinstance(marks, (list, tuple)) else [marks]
    for name, thing in list(vars(module).items()):
        if inspect.isfunction(thing) and name.startswith("test"):
            for version in _versions(name, [*getattr(thing, "pytestmark", ()), *marks]):
                yield kind(thing, version[0], None, *version[1:])
        elif _is_group(thing):
            for method, fn in _members(thing).items():
                if inspect.isfunction(fn) and method.startswith("test"):
                    for version in _versions(method, [*getattr(fn, "pytestmark", ()), *getattr(thing, "pytestmark", ()), *marks]):
                        yield kind(fn, version[0], thing, *version[1:])
        elif inspect.isclass(thing) and issubclass(thing, unittest.TestCase):
            yield from unittest.TestLoader().loadTestsFromTestCase(thing)


def collect(target):
    """The tests of a file that is written for pytest, or None if it is written for unittest.

    `target` is a module, or one test in it, like "tests.test_cards::test_ten".
    """
    name, _, wanted = target.partition("::")
    root, path = _find(name)
    if path is None:
        return None
    with open(path, encoding="utf-8") as f:
        try:
            tree = ast.parse(f.read())
        except SyntaxError:
            return None
    if not _for_pytest(tree):
        return None
    folder = os.path.dirname(path)
    if folder not in sys.path:
        sys.path.insert(0, folder)
    fixtures = {}
    for module, place in _conftests(root, folder):
        fixtures.update(_fixtures(vars(_load(module, place))))
    module = _load(name, path)
    fixtures.update(_fixtures(vars(module)))
    kind = type("Function", (Function,), {"__module__": name, "fixtures": fixtures, "shared": {}})
    tests = list(_tests(module, kind))
    if wanted:
        dotted = name + "." + wanted.replace("::", ".")
        tests = [t for t in tests if t.id() == dotted or t.id().startswith((dotted + ".", dotted + "["))]
        if not tests:
            raise LookupFailed(f"not found: {os.path.relpath(path, root)}::{wanted}")
    return tests


# ------------------------------------------------------- what pytest prints
WIDTH = 70


def _rule(text, sign="="):
    return f" {text} ".center(WIDTH, sign)


def _where(row):
    return "::".join([row["file"], *([part for part in (row["cls"], row["name"]) if part] if not row.get("broken") else [])])


def report(rows, seconds, flags=""):
    """The text of a run, like the real one with `--tb=short`."""
    kinds = {"passed": ".", "skipped": "s"}
    lines = [] if "q" in flags else [_rule("test session starts"), f"collected {len(rows)} item{'' if len(rows) == 1 else 's'}", ""]
    if "v" in flags:
        lines += [f"{_where(r)} {'FAILED' if r['status'] in ('failed', 'error') else r['status'].upper()}" for r in rows]
    else:
        for file, group in itertools.groupby(rows, key=lambda r: r["file"]):
            marks = "".join(kinds.get(r["status"], "E" if r.get("broken") else "F") for r in group)
            lines.append(marks if "q" in flags else f"{file} {marks}")
    bad = [r for r in rows if r["status"] in ("failed", "error")]
    if bad:
        lines += ["", _rule("FAILURES")]
        for r in bad:
            lines.append(_rule("ERROR collecting " + r["file"] if r.get("broken") else ".".join(filter(None, [r["cls"], r["name"]])), "_"))
            for f in r.get("frames", ()):
                lines += [f"{f['file']}:{f['line']}: in {f['func'] or '<module>'}", f"    {f['code']}"]
            lines += [f"E   {line}".rstrip() for line in r.get("message", "").split("\n")]
            if r.get("stdout"):
                lines += [_rule("Captured stdout", "-"), r["stdout"].rstrip("\n")]
        lines.append(_rule("short test summary info"))
        for r in bad:
            line = f"{'ERROR' if r.get('broken') else 'FAILED'} {_where(r)} - {r.get('message', '').split(chr(10))[0]}"
            lines.append(line if len(line) <= 110 else line[:107] + "...")
    count = collections.Counter("failed" if r["status"] == "error" and not r.get("broken") else r["status"] for r in rows)
    parts = [f"{count[k]} {k}{'s' if k == 'error' and count[k] > 1 else ''}" for k in ("failed", "passed", "skipped", "error") if count[k]]
    end = f"{', '.join(parts) or 'no tests ran'} in {seconds:.2f}s"
    return "\n".join([*lines, end if "q" in flags else _rule(end)]) + "\n"


# ------------------------------------------------------------ import pytest
def _not_here(name):
    raise AttributeError(f"pytest.{name} isn't available on this page")


module = types.ModuleType("pytest", "The part of pytest that this page knows.")
vars(module).update(raises=raises, approx=approx, fixture=fixture, mark=mark, param=param, skip=skip, fail=fail,
                    MonkeyPatch=_Patches, __getattr__=_not_here)
