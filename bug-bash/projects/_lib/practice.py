"""Runs the small checks of the pattern page, in the browser and in the build.

A check is a few lines of Python. The last line says what has to come out:

    cart = Cart()
    cart.add("tea")
    cart.items() == ["tea"]

For an error it is `pay(-5) raises ValueError`. The call at_once(f, g) runs
two functions as if two people had called them at the same moment, and gives
back both results. Such a check has to hold wherever g can cut into f.
"""

import ast
import contextlib
import io
import json
import re
import sys

import racecheck

HOME = "/workspace/practice"
MAX_LINES = 100_000    # of the learner's code, per check
RAISES = re.compile(r"^(.+) raises (\w+)$")


class _Endless(BaseException):
    """Not an Exception, so that the learner's `except` can't catch it."""


def show(value):
    """Like repr(), but texts always get double quotes, as in the code."""
    if type(value) is str:
        return json.dumps(value, ensure_ascii=False)
    if type(value) is dict:
        return "{" + ", ".join(f"{show(k)}: {show(v)}" for k, v in value.items()) + "}"
    if type(value) is list:
        return "[" + ", ".join(map(show, value)) + "]"
    if type(value) is tuple:
        return "(" + ", ".join(map(show, value)) + ("," if len(value) == 1 else "") + ")"
    if type(value) is set and value:
        return "{" + ", ".join(sorted(map(show, value))) + "}"
    return re.sub(r" at 0x[0-9a-fA-F]+", "", repr(value))


def same(got, want):
    """`==`, except that True isn't 1 and False isn't 0."""
    if isinstance(got, bool) != isinstance(want, bool) or got != want:
        return False
    if isinstance(want, (list, tuple)):
        return all(map(same, got, want))
    if isinstance(want, dict):
        return all(same(got[key], want[key]) for key in want)
    return True


def _source(text, node):
    return ast.get_source_segment(text, node)


def split(check):
    """The parts of a check: setup lines, call, expected value, and `raises`."""
    lines = check.strip().split("\n")
    error = RAISES.match(lines[-1])
    if error:
        return dict(setup="\n".join(lines[:-1]), call=error[1], want=error[2], raises=True)
    last = ast.parse(check.strip()).body[-1]
    test = getattr(last, "value", None)
    if not (isinstance(test, ast.Compare) and len(test.ops) == 1 and isinstance(test.ops[0], ast.Eq)):
        raise ValueError(f"the last line has to be `call == value` or `call raises Error`: {lines[-1]}")
    return dict(setup="\n".join(lines[:last.lineno - 1]), call=_source(check.strip(), test.left),
                want=_source(check.strip(), test.comparators[0]), raises=False)


@contextlib.contextmanager
def _guarded(path):
    """Stops the code in `path` when it goes round in circles."""
    left = MAX_LINES

    def trace(frame, event, arg):
        nonlocal left
        if frame.f_code.co_filename != path:
            return None
        if event == "line":
            left -= 1
            if left < 0:
                raise _Endless(frame.f_lineno)
        return trace

    sys.settrace(trace)
    try:
        yield
    finally:
        sys.settrace(None)


def _message(exc):
    if isinstance(exc, _Endless):
        return f"stopped after {MAX_LINES:,} lines"
    if isinstance(exc, SyntaxError):
        return f"{type(exc).__name__}: {exc.msg}"
    text = show(exc.args[0]) if type(exc) is KeyError and exc.args else str(exc).strip()
    return f"{type(exc).__name__}: {text}" if text else type(exc).__name__


def _line(exc, path):
    """The last line of the learner's file that the error went through."""
    if isinstance(exc, SyntaxError):
        return exc.lineno
    line, tb = None, exc.__traceback__
    while tb:
        if tb.tb_frame.f_code.co_filename == path:
            line = tb.tb_lineno
        tb = tb.tb_next
    return line


class _Outcome:
    """What a check gives: a value or an error."""

    def __init__(self, value=None, exc=None):
        self.value, self.exc = value, exc

    def fits(self, parts, names):
        if parts["raises"]:
            return self.exc is not None and parts["want"] in [c.__name__ for c in type(self.exc).__mro__]
        return self.exc is None and same(self.value, eval(parts["want"], names))


def _attempt(work, path=None):
    """Runs work() and keeps an error as the outcome."""
    try:
        with _guarded(path) if path else contextlib.nullcontext():
            return _Outcome(work())
    except (Exception, _Endless, SystemExit, racecheck.WouldBlock) as exc:
        return _Outcome(exc=exc)


def _plain(program, path, parts):
    names = {"__name__": "practice"}

    def work():
        exec(program, names)
        exec(parts["setup"], names)
        return eval(parts["call"], names)

    outcome = _attempt(work, path)
    return outcome, outcome.fits(parts, names)


def _two_callers(program, parts):
    """Every way in which the second call can cut into the first one. Gives
    the first outcome that is wrong, or the last one if all are right."""
    text = parts["setup"] + "\n" + parts["call"]
    tree = ast.parse(text.strip())
    at, call = next((i, n) for i, stmt in enumerate(tree.body) for n in ast.walk(stmt)
                    if isinstance(n, ast.Call) and getattr(n.func, "id", "") == "at_once")
    first, second = (compile(ast.Expression(arg), "<check>", "eval") for arg in call.args)
    before = compile(ast.Module(tree.body[:at], []), "<check>", "exec")
    call.func, call.args = ast.Name("list", ast.Load()), [ast.Name("__results__", ast.Load())]
    rest = ast.fix_missing_locations(ast.Module(tree.body[at:-1], []))
    last = ast.fix_missing_locations(ast.Expression(tree.body[-1].value))
    rest, last = compile(rest, "<check>", "exec"), compile(last, "<check>", "eval")

    def setup():
        names = {"__name__": "practice"}
        exec(program, names)
        exec(before, names)
        return names

    def finish(names):
        exec(rest, names)
        return eval(last, names)

    outcome = None
    for names, *results in racecheck.races(setup, lambda n: eval(first, n)(), lambda n: eval(second, n)()):
        names["__results__"] = results
        outcome = _attempt(lambda: finish(names))
        if not outcome.fits(parts, names):
            return outcome, False
    return outcome, True


def _row(program, path, check):
    parts, out = split(check), io.StringIO()
    racecheck.reset()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
        if "at_once(" in check:
            try:
                outcome, ok = _two_callers(program, parts)
            except Exception as exc:
                outcome, ok = _Outcome(exc=exc), False
        else:
            outcome, ok = _plain(program, path, parts)
    exc = outcome.exc
    row = dict(setup=parts["setup"], call=parts["call"], want=parts["want"], raises=parts["raises"], ok=ok,
               got=_message(exc) if exc else show(outcome.value), error=exc is not None, endless=isinstance(exc, _Endless),
               line=_line(exc, path) if exc and not ok else None, printed=out.getvalue()[:4000])
    if len(row["got"]) > 400:
        row["got"] = row["got"][:400] + "…"
    return row


def run(file, code, checks):
    """One row per check. `error` is set if the file itself can't be loaded."""
    path = f"{HOME}/{file}"
    racecheck.set_scope(HOME)
    try:
        program = compile(code, path, "exec", dont_inherit=True)
    except (SyntaxError, ValueError) as exc:
        return dict(error=dict(message=_message(exc), line=_line(exc, path)), rows=[])
    with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
        loaded = _attempt(lambda: exec(program, {"__name__": "practice"}), path)
    if loaded.exc:
        return dict(error=dict(message=_message(loaded.exc), line=_line(loaded.exc, path)), rows=[])
    return dict(error=None, rows=[_row(program, path, check) for check in checks])


def look(file, code, snippet):
    """What the last line of a snippet gives when the code is loaded."""
    path, names = f"{HOME}/{file}", {"__name__": "practice"}
    tree = ast.parse(snippet.strip())

    def work():
        exec(compile(code, path, "exec", dont_inherit=True), names)
        exec(compile(ast.Module(tree.body[:-1], []), "<snippet>", "exec"), names)
        return eval(compile(ast.Expression(tree.body[-1].value), "<snippet>", "eval"), names)

    with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
        outcome = _attempt(work, path)
    return _message(outcome.exc) if outcome.exc else show(outcome.value)
