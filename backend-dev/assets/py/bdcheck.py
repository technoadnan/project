"""Grades a learner's main.py against an exercise's hidden checks.

The same file runs in the browser (inside the Pyodide worker, see assets/py-worker.js) and in
tools/build-exercises.py, which proves every solution passes and every starter fails before the
site is published. Checks are plain functions named test_* whose docstring is the label the
learner sees. A check asks for what it needs by parameter name:

    m    the freshly loaded main.py module (every check gets a new copy, so state never leaks)
    app  m.app
    c    an httpx.AsyncClient wired straight into m.app (no network)

Helpers available inside checks: client_for(app), lifespan(app), raises(Exc, fn, ...),
araises(Exc, coro), captured() (collects print output).
"""
import ast
import asyncio
import contextlib
import inspect
import io
import json
import linecache
import sys
import time
import traceback
import types

FILE = "main.py"
LIMIT = 4.0  # seconds a single check may wait; a busy loop is stopped by the page instead

# The browser has no threads. FastAPI runs plain `def` endpoints in a thread pool through
# anyio, so run them inline instead. Done everywhere, so the build sees what the browser sees.
try:
    import anyio.to_thread

    async def _inline(func, *args, **_ignored):
        return func(*args)

    anyio.to_thread.run_sync = _inline
except ImportError:  # pragma: no cover - only when FastAPI's stack is missing
    pass


class Problem(Exception):
    """A plain-language failure from the harness itself (not an assertion in a check)."""


# ---------------------------------------------------------------- loading the learner's code

def _remember(code):
    linecache.cache[FILE] = (len(code), None, code.splitlines(True), FILE)


def load(code, name="main"):
    """Execute main.py as a brand-new module."""
    mod = types.ModuleType(name)
    mod.__file__ = FILE
    sys.modules[name] = mod
    exec(compile(code, FILE, "exec"), mod.__dict__)
    return mod


def app_of(mod):
    app = getattr(mod, "app", None)
    if app is None:
        raise Problem("main.py needs a module-level app, for example: app = FastAPI()")
    return app


# ---------------------------------------------------------------- describing errors

def where(exc):
    """The last line of main.py involved in an exception, or None."""
    if isinstance(exc, SyntaxError) and exc.filename == FILE:
        return exc.lineno
    line = None
    for frame in traceback.extract_tb(exc.__traceback__):
        if frame.filename == FILE:
            line = frame.lineno
    return line


def describe(exc):
    if isinstance(exc, SyntaxError):
        return f"{type(exc).__name__}: {exc.msg}"
    text = "".join(traceback.format_exception_only(type(exc), exc)).strip()
    return text.splitlines()[-1] if text else type(exc).__name__


def info(exc):
    """What the page shows for an exception: message, line in main.py and a short trace."""
    if isinstance(exc, SyntaxError):
        lines = [f'  File "main.py", line {exc.lineno}']
        if exc.text:
            lines.append("    " + exc.text.rstrip("\n"))
            if exc.offset:
                lines.append("    " + " " * (exc.offset - 1) + "^")
        lines.append(describe(exc))
        return {"msg": describe(exc), "line": exc.lineno, "trace": "\n".join(lines)}
    frames = [f for f in traceback.extract_tb(exc.__traceback__) if f.filename == FILE]
    lines = ["Traceback (only your code):"] if frames else []
    for f in frames:
        lines.append(f'  File "main.py", line {f.lineno}, in {f.name}')
        if f.line:
            lines.append("    " + f.line.strip())
    lines.append(describe(exc))
    return {"msg": describe(exc), "line": where(exc), "trace": "\n".join(lines)}


# ---------------------------------------------------------------- tools for checks

class _Recorder:
    """Wraps an ASGI app to remember the exception it raised, so a failing check can say why."""

    live = []

    def __init__(self, app):
        self.app = app
        self.error = None
        _Recorder.live.append(self)

    async def __call__(self, scope, receive, send):
        try:
            await self.app(scope, receive, send)
        except Exception as exc:
            self.error = exc
            raise


def client_for(app, base_url="http://testserver"):
    import httpx

    transport = httpx.ASGITransport(app=_Recorder(app), raise_app_exceptions=False)
    return httpx.AsyncClient(transport=transport, base_url=base_url)


def lifespan(app):
    """Run the app's startup on enter and its shutdown on exit."""
    return app.router.lifespan_context(app)


def raises(exc_type, fn, *args, **kwargs):
    name = getattr(fn, "__name__", "it")
    try:
        fn(*args, **kwargs)
    except exc_type as exc:
        return exc
    except Exception as exc:
        raise AssertionError(f"Expected {exc_type.__name__} from {name}(), got {type(exc).__name__}: {exc}")
    raise AssertionError(f"Expected {name}() to raise {exc_type.__name__}, but it returned normally")


async def araises(exc_type, awaitable):
    try:
        await awaitable
    except exc_type as exc:
        return exc
    except Exception as exc:
        raise AssertionError(f"Expected {exc_type.__name__}, got {type(exc).__name__}: {exc}")
    raise AssertionError(f"Expected {exc_type.__name__} to be raised, but nothing was raised")


@contextlib.contextmanager
def captured():
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        yield buf


HELPERS = {
    "client_for": client_for,
    "lifespan": lifespan,
    "raises": raises,
    "araises": araises,
    "captured": captured,
    "Problem": Problem,
}


# ---------------------------------------------------------------- the checks themselves

def collect(checks_src):
    """[(label, function)] in the order they are written."""
    ns = {"__name__": "checks", **HELPERS}
    exec(compile(checks_src, "checks.py", "exec"), ns)
    out = []
    for name, fn in ns.items():
        if name.startswith("test_") and inspect.isfunction(fn):
            doc = (inspect.getdoc(fn) or name[5:].replace("_", " ")).strip().splitlines()[0]
            out.append((doc, fn))
    return out


def labels(checks_src):
    tree = ast.parse(checks_src)
    return [
        (ast.get_docstring(node) or node.name[5:].replace("_", " ")).strip().splitlines()[0]
        for node in tree.body
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)) and node.name.startswith("test_")
    ]


async def _fixtures(fn, mod, stack):
    kwargs = {}
    for name in inspect.signature(fn).parameters:
        if name == "m":
            kwargs[name] = mod
        elif name == "app":
            kwargs[name] = app_of(mod)
        elif name == "c":
            kwargs[name] = await stack.enter_async_context(client_for(app_of(mod)))
        else:
            raise Problem(f"Unknown check parameter: {name}")
    return kwargs


async def _one(code, label, fn, limit):
    started = time.perf_counter()
    out = io.StringIO()
    _Recorder.live = []
    result = {"name": label, "ok": False, "msg": None, "line": None}
    try:
        with contextlib.redirect_stdout(out):
            mod = load(code)
            async with contextlib.AsyncExitStack() as stack:
                kwargs = await _fixtures(fn, mod, stack)
                outcome = fn(**kwargs)
                if inspect.isawaitable(outcome):
                    await asyncio.wait_for(outcome, limit)
        result["ok"] = True
    except AssertionError as exc:
        result["msg"] = str(exc) or "This check failed."
        cause = next((r.error for r in _Recorder.live if r.error is not None), None)
        if cause is not None:
            result["msg"] += f"\nYour app raised {describe(cause)}"
            result["line"] = where(cause)
    except (asyncio.TimeoutError, TimeoutError):
        result["msg"] = f"Still waiting after {limit:g} seconds. Is something awaiting forever?"
    except Problem as exc:
        result["msg"] = str(exc)
    except Exception as exc:
        detail = info(exc)
        result["msg"] = detail["msg"]
        result["line"] = detail["line"]
        if detail["line"]:
            result["trace"] = detail["trace"]
    result["ms"] = round((time.perf_counter() - started) * 1000, 1)
    printed = out.getvalue()
    if printed:
        result["out"] = printed[-4000:]
    return result


async def grade(code, checks_src, limit=LIMIT):
    """Run every check against main.py. Returns a JSON-ready dict."""
    _remember(code)
    checks = collect(checks_src)
    res = {"checks": [], "error": None, "out": "", "passed": 0, "total": len(checks)}

    def skipped(why):
        return [{"name": label, "ok": False, "msg": why, "line": None, "skipped": True} for label, _ in checks]

    try:
        compile(code, FILE, "exec")
    except SyntaxError as exc:
        res["error"] = info(exc)
        res["checks"] = skipped("Not run: fix the syntax error first.")
        return res

    buf = io.StringIO()
    try:
        with contextlib.redirect_stdout(buf), contextlib.redirect_stderr(buf):
            load(code)
    except BaseException as exc:  # SystemExit and KeyboardInterrupt from learner code included
        res["out"] = buf.getvalue()[-8000:]
        res["error"] = info(exc)
        res["checks"] = skipped("Not run: main.py failed while loading.")
        return res
    res["out"] = buf.getvalue()[-8000:]

    for label, fn in checks:
        res["checks"].append(await _one(code, label, fn, limit))
    res["passed"] = sum(1 for c in res["checks"] if c["ok"])
    return res


async def run(code):
    """Run main.py once and return what it printed. Top-level await is allowed here."""
    _remember(code)
    buf = io.StringIO()
    try:
        flags = ast.PyCF_ALLOW_TOP_LEVEL_AWAIT
        compiled = compile(code, FILE, "exec", flags=flags)
        mod = types.ModuleType("main")
        mod.__file__ = FILE
        sys.modules["main"] = mod
        with contextlib.redirect_stdout(buf), contextlib.redirect_stderr(buf):
            outcome = eval(compiled, mod.__dict__)
            if inspect.isawaitable(outcome):
                await asyncio.wait_for(outcome, LIMIT * 2)
        return {"out": buf.getvalue()[-20000:], "error": None}
    except BaseException as exc:
        return {"out": buf.getvalue()[-20000:], "error": info(exc)}


# ---------------------------------------------------------------- the request panel

_play = {"code": None, "app": None, "life": None}


async def _stop_play():
    life, _play["life"] = _play["life"], None
    if life is not None:
        with contextlib.suppress(BaseException):
            await life.__aexit__(None, None, None)
    _play.update(code=None, app=None)


async def request(code, method, path, headers=None, body="", fresh=False):
    """Send one request to the learner's app. The app keeps its state between requests until the code changes."""
    started_app = False
    out = io.StringIO()
    if fresh or _play["code"] != code:
        await _stop_play()
        _remember(code)
        try:
            with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
                mod = load(code, "main")
                app = app_of(mod)
                life = None
                if hasattr(app, "router") and hasattr(app.router, "lifespan_context"):
                    life = app.router.lifespan_context(app)
                    await life.__aenter__()
        except Problem as exc:
            return {"error": {"msg": str(exc), "line": None, "trace": str(exc)}, "out": out.getvalue()}
        except BaseException as exc:
            return {"error": info(exc), "out": out.getvalue()}
        _play.update(code=code, app=app, life=life)
        started_app = True
    started = time.perf_counter()
    try:
        async with client_for(_play["app"], base_url="http://localhost:8000") as client:
            recorder = _Recorder.live[-1]
            with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
                resp = await asyncio.wait_for(
                    client.request(method, path, headers=headers or {}, content=body.encode() if body else None),
                    LIMIT,
                )
    except (asyncio.TimeoutError, TimeoutError):
        return {"error": {"msg": f"No response after {LIMIT:g} seconds.", "line": None, "trace": ""}, "out": out.getvalue()}
    except Exception as exc:
        return {"error": info(exc), "out": out.getvalue()}
    _Recorder.live = []
    text = resp.text
    return {
        "status": resp.status_code,
        "reason": resp.reason_phrase,
        "headers": [[k, v] for k, v in resp.headers.items()],
        "body": text[:200000],
        "size": len(resp.content),
        "ms": round((time.perf_counter() - started) * 1000, 1),
        "out": out.getvalue()[-8000:],
        "error": info(recorder.error) if recorder.error is not None else None,
        "started": started_app,
    }


def as_json(value):
    return json.dumps(value, default=str)
