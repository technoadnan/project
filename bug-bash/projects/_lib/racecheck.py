"""Threads and race checks that need no operating-system threads.

The browser build of Python can't start threads, and on a real machine a race
may only show up once in a million runs. This module replaces both problems
with something repeatable:

* threading.Lock, RLock, Thread and ThreadPoolExecutor become "virtual". A
  thread runs when somebody waits for it, on top of the waiting one.
* races(setup, a, b) runs operation A and, at every point where A touches
  shared state, lets operation B cut in and run to the end. One yield per
  interleaving, always in the same order.

Limits: a worker that loops forever on a queue while its producer is blocked
can't be simulated. Use ThreadPoolExecutor for worker pools.
"""

import collections
import concurrent.futures
import concurrent.futures.thread
import dis
import os
import sqlite3
import sys
import threading
import time
import weakref

_real = {
    "Lock": threading.Lock, "RLock": threading.RLock, "Thread": threading.Thread,
    "_allocate_lock": threading._allocate_lock, "get_ident": threading.get_ident,
    "sleep": time.sleep, "Pool": concurrent.futures.thread.ThreadPoolExecutor, "connect": sqlite3.connect,
}


class WouldBlock(BaseException):
    """B needs something A still holds, so B would simply wait: not a race."""


class _Abandon(BaseException):
    """Unwinds A after B turned out to be blocked."""


class Deadlock(RuntimeError):
    pass


class _Scheduler:
    def __init__(self):
        self.reset()

    def reset(self):
        self.current = 1
        self.last_id = 1
        self.runnable = collections.deque()
        self.racing = False
        self.blocked = False

    def new_id(self):
        self.last_id += 1
        return self.last_id

    def run_one(self):
        """Start one waiting thread on top of the current one. False if none can."""
        for i, task in enumerate(self.runnable):
            if task.can_start():
                del self.runnable[i]
                below = self.current
                self.current = task.ident
                try:
                    task.run_now()
                finally:
                    self.current = below
                return True
        return False


S = _Scheduler()
_locks = weakref.WeakSet()


class VLock:
    def __init__(self):
        self._owner = None
        _locks.add(self)

    def acquire(self, blocking=True, timeout=-1):
        if self._owner is not None:
            if not blocking:
                return False
            while self._owner is not None:
                if S.run_one():
                    continue
                if timeout is not None and timeout >= 0:
                    return False
                if self._owner == S.current:
                    raise Deadlock("deadlock: this thread already holds the lock, so it would wait for itself forever")
                if S.racing:
                    S.blocked = True
                    raise WouldBlock()
                raise Deadlock("deadlock: every thread is waiting for another one to finish")
        self._owner = S.current
        return True

    def release(self):
        if self._owner is None:
            raise RuntimeError("release unlocked lock")
        self._owner = None

    def locked(self):
        return self._owner is not None

    def _force_free(self):
        self._owner = None

    __enter__ = acquire

    def __exit__(self, *exc):
        self.release()

    def __repr__(self):
        return f"<{'locked' if self._owner else 'unlocked'} lock>"


class VRLock:
    def __init__(self):
        self._block = VLock()
        self._count = 0

    def acquire(self, blocking=True, timeout=-1):
        if self._block._owner == S.current:
            self._count += 1
            return True
        if self._block.acquire(blocking, timeout):
            self._count = 1
            return True
        return False

    def release(self):
        if self._block._owner != S.current:
            raise RuntimeError("cannot release un-acquired lock")
        self._count -= 1
        if not self._count:
            self._block.release()

    def locked(self):
        return self._block.locked()

    __enter__ = acquire

    def __exit__(self, *exc):
        self.release()

    # What threading.Condition needs from its lock.
    def _release_save(self):
        state = (self._count, self._block._owner)
        self._count = 0
        self._block.release()
        return state

    def _acquire_restore(self, state):
        self._block.acquire()
        self._count, self._block._owner = state

    def _is_owned(self):
        return self._block._owner == S.current


class _ThreadTask:
    def __init__(self, thread):
        self.thread, self.ident = thread, thread._v_id

    def can_start(self):
        return True

    def run_now(self):
        t = self.thread
        try:
            t.run()
        except Exception:
            t._v_error = sys.exc_info()
            threading.excepthook(threading.ExceptHookArgs((*sys.exc_info(), t)))
        finally:
            t._v_done = True
            threading._active.pop(t._v_id, None)


class VThread(_real["Thread"]):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._v_id, self._v_done, self._v_error = None, False, None

    def start(self):
        if self._v_id is not None:
            raise RuntimeError("threads can only be started once")
        self._v_id = S.new_id()
        threading._active[self._v_id] = self
        S.runnable.append(_ThreadTask(self))

    def join(self, timeout=None):
        if self._v_id is None:
            raise RuntimeError("cannot join thread before it is started")
        if self._v_id == S.current:
            raise RuntimeError("cannot join current thread")
        while not self._v_done:
            if not S.run_one():
                if timeout is not None:
                    return
                raise Deadlock(f"deadlock: {self.name} is waiting for the thread that joins it. "
                               "Long-lived worker loops can't run here; use ThreadPoolExecutor")

    def is_alive(self):
        return self._v_id is not None and not self._v_done

    @property
    def ident(self):
        return self._v_id

    native_id = ident


class _PoolTask:
    def __init__(self, pool, future, fn, args, kwargs):
        self.pool, self.future, self.call = pool, future, (fn, args, kwargs)
        self.ident = None

    def can_start(self):
        if self.pool._active >= self.pool._max_workers:
            return False
        self.ident = min(self.pool._idle) if self.pool._idle else None
        if self.ident is None:
            self.ident = S.new_id()
            self.pool._names[self.ident] = f"{self.pool._prefix}_{len(self.pool._names)}"
        return True

    def run_now(self):
        pool, future = self.pool, self.future
        pool._idle.discard(self.ident)
        pool._active += 1
        pool.peak = max(pool.peak, pool._active)
        thread = threading._active.get(self.ident)
        if thread is None:
            thread = threading._active[self.ident] = VThread(name=pool._names[self.ident], daemon=True)
            thread._v_id = self.ident
        try:
            if future.set_running_or_notify_cancel():
                fn, args, kwargs = self.call
                try:
                    result = fn(*args, **kwargs)
                except (WouldBlock, _Abandon):
                    raise
                except BaseException as exc:
                    future.set_exception(exc)
                else:
                    future.set_result(result)
        finally:
            self.call = None
            pool._active -= 1
            pool._idle.add(self.ident)
            pool._left -= 1


class VPool(concurrent.futures.Executor):
    """ThreadPoolExecutor: tasks start when somebody waits, at most
    max_workers of them at a time."""

    _count = 0

    def __init__(self, max_workers=None, thread_name_prefix="", initializer=None, initargs=()):
        if max_workers is None:
            max_workers = 8
        if max_workers <= 0:
            raise ValueError("max_workers must be greater than 0")
        VPool._count += 1
        self._prefix = thread_name_prefix or f"ThreadPoolExecutor-{VPool._count}"
        self._max_workers = max_workers
        self._active = self._left = self.peak = 0
        self._idle, self._names = set(), {}
        self._closed = False
        pools.append(self)

    def submit(self, fn, /, *args, **kwargs):
        if self._closed:
            raise RuntimeError("cannot schedule new futures after shutdown")
        future = concurrent.futures.Future()
        self._left += 1
        S.runnable.append(_PoolTask(self, future, fn, args, kwargs))
        return future

    def shutdown(self, wait=True, *, cancel_futures=False):
        self._closed = True
        if cancel_futures:
            for task in [t for t in S.runnable if getattr(t, "pool", None) is self]:
                task.future.cancel()
                task.future.set_running_or_notify_cancel()
                S.runnable.remove(task)
                self._left -= 1
        while wait and self._left:
            if not S.run_one():
                raise Deadlock("deadlock: a pool worker is waiting for something that can't happen until it finishes")


pools = []    # every pool made since the last reset(), so tests can check sizes


def _vsleep(seconds):
    if seconds < 0:
        raise ValueError("sleep length must be non-negative")
    while S.run_one():
        pass


def _locked_out(exc):
    return "locked" in str(exc) or "busy" in str(exc)


class VCursor(sqlite3.Cursor):
    def _guard(self, method, *args):
        try:
            return getattr(super(), method)(*args)
        except sqlite3.OperationalError as exc:
            if S.racing and _locked_out(exc):
                S.blocked = True
                raise WouldBlock() from None
            raise

    def execute(self, *args):
        return self._guard("execute", *args)

    def executemany(self, *args):
        return self._guard("executemany", *args)


class VConnection(sqlite3.Connection):
    def cursor(self, factory=VCursor):
        return super().cursor(factory)

    def execute(self, *args):
        return self.cursor().execute(*args)

    def executemany(self, *args):
        return self.cursor().executemany(*args)

    def commit(self):
        try:
            return super().commit()
        except sqlite3.OperationalError as exc:
            if S.racing and _locked_out(exc):
                S.blocked = True
                raise WouldBlock() from None
            raise

    def __exit__(self, etype, value, tb):
        if etype is None:
            try:
                self.commit()
            except BaseException:
                self.rollback()
                raise
        else:
            self.rollback()
        return False


def _vconnect(database, timeout=0, *args, **kwargs):
    kwargs.setdefault("factory", VConnection)
    kwargs["check_same_thread"] = False
    return _real["connect"](database, *args, timeout=0, **kwargs)


def _vcurrent():
    """The Thread object of the running virtual thread."""
    if S.current == 1:
        return threading._main_thread
    thread = threading._active.get(S.current)
    if thread is None:
        thread = threading._active[S.current] = VThread(name=f"Thread-{S.current}", daemon=True)
        thread._v_id = S.current
    return thread


def install():
    threading.current_thread = _vcurrent
    threading.Lock = threading._allocate_lock = VLock
    threading.RLock = VRLock
    threading.Thread = VThread
    threading.get_ident = lambda: S.current
    time.sleep = _vsleep
    concurrent.futures.ThreadPoolExecutor = VPool
    concurrent.futures.thread.ThreadPoolExecutor = VPool
    sqlite3.connect = _vconnect


def installed():
    return threading.Lock is VLock


def reset():
    for ident in range(2, S.last_id + 1):
        threading._active.pop(ident, None)
    S.reset()
    pools.clear()
    for lock in list(_locks):
        lock._force_free()


# ------------------------------------------------------------------- races
_scope = {"root": None, "skip": ()}
_TOOL = 3
# Instructions that only move values between local variables and the stack.
# Nothing another thread does can matter between two of these.
_LOCAL = ("LOAD_FAST", "STORE_FAST", "LOAD_CONST", "LOAD_SMALL_INT", "POP_", "COPY", "SWAP", "JUMP", "RESUME", "NOP",
          "CACHE", "PUSH_NULL", "NOT_TAKEN", "RETURN", "COMPARE_OP", "IS_OP", "UNARY", "TO_BOOL", "BUILD_", "KW_NAMES",
          "EXTENDED_ARG", "PRECALL", "MAKE_CELL", "COPY_FREE", "FORMAT", "CONVERT", "END_", "INTERPRETER_EXIT", "RERAISE",
          "PUSH_EXC", "CHECK_EXC", "LOAD_COMMON", "SET_FUNCTION", "MAKE_FUNCTION", "UNPACK", "LIST_", "MAP_", "SET_ADD",
          "SET_UPDATE", "DICT_", "IMPORT")


def set_scope(root, skip=("server.py", "test_client.py")):
    """Only code under root is explored, never tests or the files in skip."""
    _scope.update(root=os.path.realpath(root) + os.sep, skip=tuple(skip))


def _in_scope(filename):
    base = os.path.basename(filename)
    return (_scope["root"] is not None and os.path.realpath(filename).startswith(_scope["root"])
            and not base.startswith("test_") and base not in _scope["skip"])


def _shared_offsets(code):
    return {i.offset for i in dis.get_instructions(code) if not i.opname.startswith(_LOCAL)}


def _call(op, obj):
    try:
        return op(obj)
    except Deadlock:
        raise
    except Exception as exc:
        return exc


class _Probe:
    """Counts the points where A touches shared state, and calls `cut` at one."""

    def __init__(self, codes):
        self.codes, self.offsets = codes, {c: _shared_offsets(c) for c in codes}
        self.count, self.at, self.cut, self.trail = 0, None, None, None

    def __enter__(self):
        mon = sys.monitoring
        mon.use_tool_id(_TOOL, "racecheck")
        mon.register_callback(_TOOL, mon.events.INSTRUCTION, self._tick)
        for code in self.codes:
            mon.set_local_events(_TOOL, code, mon.events.INSTRUCTION)
        return self

    def __exit__(self, *exc):
        mon = sys.monitoring
        for code in self.codes:
            mon.set_local_events(_TOOL, code, 0)
        mon.register_callback(_TOOL, mon.events.INSTRUCTION, None)
        mon.free_tool_id(_TOOL)

    def _tick(self, code, offset):
        if offset not in self.offsets[code]:
            return sys.monitoring.DISABLE
        n = self.count
        self.count += 1
        if self.trail is not None:
            self.trail.append((code, offset))
        if n == self.at:
            self.cut()

    def run(self, op, obj, at=None, cut=None, trail=None):
        self.count, self.at, self.cut, self.trail = 0, at, cut, trail
        try:
            return _call(op, obj)
        finally:
            self.at = self.trail = None


def _discover(steps):
    """Code objects under the student's folder that run during `steps`."""
    mon, found = sys.monitoring, {}

    def started(code, offset):
        if _in_scope(code.co_filename):
            found[code] = True
        return mon.DISABLE

    mon.use_tool_id(_TOOL, "racecheck")
    mon.register_callback(_TOOL, mon.events.PY_START, started)
    mon.set_events(_TOOL, mon.events.PY_START)
    try:
        steps()
    finally:
        mon.set_events(_TOOL, 0)
        mon.register_callback(_TOOL, mon.events.PY_START, None)
        mon.free_tool_id(_TOOL)
        mon.restart_events()
    return list(found)


def _pick(trail, limit):
    """Cut points to try: the first visit to every instruction, then the
    last visits, then an even spread."""
    first, last = {}, {}
    for i, where in enumerate(trail):
        first.setdefault(where, i)
        last[where] = i
    chosen = list(dict.fromkeys([*first.values(), *last.values()]))
    if len(chosen) > limit:
        step = len(chosen) / limit
        chosen = [chosen[int(i * step)] for i in range(limit)]
    elif len(trail) > len(chosen):
        spare = limit - len(chosen)
        step = max(1, len(trail) // max(1, spare))
        chosen += [i for i in range(0, len(trail), step)][:spare]
    return sorted(set(chosen))


def races(setup, a, b, limit=160):
    """Yield (obj, result_a, result_b) for A alone then B, B alone then A, and
    B cutting in at every point inside A. An exception raised by an operation
    is its result. Every yield starts from a fresh setup()."""
    def dry():
        obj = setup()
        _call(a, obj)
        _call(b, obj)

    codes = _discover(dry)
    for first, second, swap in ((a, b, False), (b, a, True)):
        reset()
        obj = setup()
        r1, r2 = _call(first, obj), _call(second, obj)
        yield (obj, r2, r1) if swap else (obj, r1, r2)

    reset()
    with _Probe(codes) as probe:
        trail = []
        probe.run(a, setup(), trail=trail)
    points = _pick(trail, limit)

    for at in points:
        reset()
        obj = setup()
        box = []

        def cut():
            S.racing, S.blocked = True, False
            above = S.current
            S.current = S.new_id()
            try:
                box.append(_call(b, obj))
            except WouldBlock:
                raise _Abandon() from None
            finally:
                S.racing, S.current = False, above

        with _Probe(codes) as probe:
            try:
                ra = probe.run(a, obj, at=at, cut=cut)
            except (_Abandon, WouldBlock):
                continue
        if box:
            yield obj, ra, box[0]
    reset()


def pool_races(run, limit=120):
    """Yield run()'s result with the pool's next waiting task cutting in at
    each point where a running one touches shared state."""
    def dry():
        run()

    codes = _discover(dry)
    reset()
    with _Probe(codes) as probe:
        trail = []
        probe.run(lambda _: run(), None, trail=trail)
    for at in _pick(trail, limit):
        reset()
        with _Probe(codes) as probe:
            result = probe.run(lambda _: run(), None, at=at, cut=S.run_one)
        yield result
    reset()


def together(count, timeout=5):
    """A barrier for tests: call it from inside `count` tasks to prove they
    overlap. Raises threading.BrokenBarrierError if they never do."""
    return threading.Barrier(count, timeout=timeout).wait


def run_threads(*calls):
    """Run each call in its own thread and return the results in order."""
    results = [None] * len(calls)

    def work(i, call):
        try:
            results[i] = call()
        except Exception as exc:
            results[i] = exc

    threads = [threading.Thread(target=work, args=(i, call)) for i, call in enumerate(calls)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    return results
