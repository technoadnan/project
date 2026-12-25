---
id: worker-pool
lesson: 23
title: A worker pool with backpressure
level: hard
kind: py
mins: 25
summary: Producers and consumers joined by a bounded queue, so a fast producer can't run away with memory.
---
A producer reads items (rows from a file, messages from Kafka) and workers process them. If the producer is faster, an unbounded queue grows until memory runs out. A **bounded** queue gives you **backpressure**: when it's full, the producer waits.

Write `async run_pool(items, handle, workers=3, queue_size=5)`:

- One producer puts each item from `items` (any iterable, read lazily) into an `asyncio.Queue(maxsize=queue_size)`.
- `workers` tasks take items and `await handle(item)`.
- Returns `(results, errors)`: `results[item] = return value`; `errors[item] = str(exc)` when `handle` raises. A failing item never stops its worker.
- Returns only when every item is processed, and leaves no worker running.

## Hints
- `await queue.put(item)` waits while the queue is full: that's the backpressure.
- Workers loop on `item = await queue.get()`, and call `queue.task_done()` in a `finally`.
- After producing everything, `await queue.join()` waits until every item is done. Then cancel the workers and `await asyncio.gather(*tasks, return_exceptions=True)` so they're really gone.

## Starter
```python
import asyncio


async def run_pool(items, handle, workers=3, queue_size=5):
    results, errors = {}, {}
    for item in items:
        results[item] = await handle(item)
    return results, errors
```

## Solution
```python
import asyncio


async def run_pool(items, handle, workers=3, queue_size=5):
    queue: asyncio.Queue = asyncio.Queue(maxsize=queue_size)
    results, errors = {}, {}

    async def worker():
        while True:
            item = await queue.get()
            try:
                results[item] = await handle(item)
            except Exception as exc:
                errors[item] = str(exc)
            finally:
                queue.task_done()

    tasks = [asyncio.create_task(worker()) for _ in range(workers)]
    try:
        for item in items:
            await queue.put(item)
        await queue.join()
    finally:
        for t in tasks:
            t.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
    return results, errors
```

## Checks
```python
import asyncio


class Tracker:
    def __init__(self, n):
        self.n = n
        self.produced = 0
        self.started = 0
        self.running = 0
        self.peak = 0
        self.ahead = 0

    def items(self):
        for i in range(self.n):
            self.produced += 1
            self.ahead = max(self.ahead, self.produced - self.started)
            yield i

    async def handle(self, item):
        self.started += 1
        self.running += 1
        self.peak = max(self.peak, self.running)
        try:
            await asyncio.sleep(0.005)
            if item % 7 == 3:
                raise ValueError(f"bad item {item}")
            return item * 10
        finally:
            self.running -= 1


async def test_all_processed(m):
    """Every item is processed once"""
    t = Tracker(20)
    results, errors = await m.run_pool(t.items(), t.handle, workers=3, queue_size=5)
    assert set(results) | set(errors) == set(range(20)), f"Every item should end up in results or errors, missing {set(range(20)) - set(results) - set(errors)}"
    assert all(results[i] == i * 10 for i in results), "results[item] should be handle(item)'s return value"
    assert t.started == 20, f"handle() should run once per item, ran {t.started} times"


async def test_errors(m):
    """Failures go to errors and don't stop the pool"""
    t = Tracker(20)
    results, errors = await m.run_pool(t.items(), t.handle, workers=2)
    assert sorted(errors) == [3, 10, 17], f"Items 3, 10 and 17 fail, errors has {sorted(errors)}"
    assert errors[3] == "bad item 3"
    assert len(results) == 17


async def test_workers(m):
    """Exactly `workers` items run at once"""
    t = Tracker(30)
    await m.run_pool(t.items(), t.handle, workers=4, queue_size=10)
    assert t.peak == 4, f"With workers=4, 4 items should run at once, peak was {t.peak}"


async def test_backpressure(m):
    """The producer never runs far ahead of the workers"""
    t = Tracker(60)
    await m.run_pool(t.items(), t.handle, workers=2, queue_size=5)
    assert t.ahead <= 5 + 1, f"With queue_size=5 the producer should be at most about 6 items ahead, it got {t.ahead} ahead. Use asyncio.Queue(maxsize=queue_size)."


async def test_clean_exit(m):
    """No worker is left running"""
    before = {t for t in asyncio.all_tasks() if not t.done()}
    t = Tracker(10)
    await m.run_pool(t.items(), t.handle, workers=3)
    await asyncio.sleep(0)
    leftover = [x for x in asyncio.all_tasks() if not x.done() and x not in before and x is not asyncio.current_task()]
    assert not leftover, f"{len(leftover)} worker task(s) still running after run_pool returned: cancel them"
```

## Takeaway
The same shape runs Celery workers, Go worker pools and Kafka consumers. The bounded queue is the important part: backpressure is what keeps a burst of input from turning into an out-of-memory crash.
