---
id: lru-ttl-cache
lesson: 13
title: An LRU cache with expiry
level: medium
kind: py
mins: 20
summary: Build the in-memory cache behind every fast API, with LRU eviction and a time-to-live.
---
A cache has two jobs: answer fast, and stay small. Memory runs out, so when the cache is full it **evicts** the entry used least recently (LRU). Data also goes stale, so every entry gets a **time-to-live** (TTL) after which it counts as missing.

Build `TTLCache(capacity, ttl, clock=time.monotonic)`:

- `get(key)` returns the value, or `None` if the key is missing or expired. A successful `get` makes the key the most recently used.
- `set(key, value)` stores the value with a fresh TTL and makes it the most recently used. If that pushes the cache over `capacity`, evict the least recently used key.
- `delete(key)` removes a key if present.
- `len(cache)` counts entries that have not expired.
- `hits` and `misses` count the outcomes of `get`.

The `clock` argument returns the current time in seconds. The checks pass a fake clock, so never call `time` directly inside the class.

## Hints
- `collections.OrderedDict` remembers insertion order; `move_to_end(key)` marks a key as most recent and `popitem(last=False)` removes the oldest.
- Store `(value, expires_at)` and compare `expires_at` with `self.clock()` on every read.
- Delete an expired entry when you find it, so it doesn't count towards the capacity.

## Starter
```python
import time
from collections import OrderedDict


class TTLCache:
    def __init__(self, capacity, ttl, clock=time.monotonic):
        self.capacity = capacity
        self.ttl = ttl
        self.clock = clock
        self.hits = 0
        self.misses = 0
        self._data = OrderedDict()  # key -> (value, expires_at)

    def get(self, key):
        raise NotImplementedError

    def set(self, key, value):
        raise NotImplementedError

    def delete(self, key):
        raise NotImplementedError

    def __len__(self):
        raise NotImplementedError


cache = TTLCache(capacity=2, ttl=60)
```

## Solution
```python
import time
from collections import OrderedDict


class TTLCache:
    def __init__(self, capacity, ttl, clock=time.monotonic):
        self.capacity = capacity
        self.ttl = ttl
        self.clock = clock
        self.hits = 0
        self.misses = 0
        self._data = OrderedDict()  # key -> (value, expires_at)

    def get(self, key):
        item = self._data.get(key)
        if item is None or item[1] <= self.clock():
            self._data.pop(key, None)
            self.misses += 1
            return None
        self._data.move_to_end(key)
        self.hits += 1
        return item[0]

    def set(self, key, value):
        self._data[key] = (value, self.clock() + self.ttl)
        self._data.move_to_end(key)
        while len(self._data) > self.capacity:
            self._data.popitem(last=False)

    def delete(self, key):
        self._data.pop(key, None)

    def __len__(self):
        now = self.clock()
        for key in [k for k, (_, exp) in self._data.items() if exp <= now]:
            del self._data[key]
        return len(self._data)


cache = TTLCache(capacity=2, ttl=60)
```

## Checks
```python
class Clock:
    def __init__(self):
        self.now = 1000.0

    def __call__(self):
        return self.now


def test_basic(m):
    """set then get returns the value; unknown keys return None"""
    c = m.TTLCache(3, 60, Clock())
    c.set("a", 1)
    assert c.get("a") == 1, f"get('a') returned {c.get('a')!r}, expected 1"
    assert c.get("nope") is None, "get() of a missing key should return None"


def test_lru(m):
    """When full, the least recently used key is evicted"""
    c = m.TTLCache(2, 60, Clock())
    c.set("a", 1)
    c.set("b", 2)
    c.get("a")          # a is now the most recent
    c.set("c", 3)       # so b must go
    assert c.get("b") is None, "'b' was least recently used and should have been evicted"
    assert c.get("a") == 1 and c.get("c") == 3, "'a' and 'c' should still be cached"


def test_update(m):
    """Setting an existing key updates it without growing the cache"""
    c = m.TTLCache(2, 60, Clock())
    c.set("a", 1)
    c.set("b", 2)
    c.set("a", 10)
    c.set("c", 3)       # b is now the oldest
    assert c.get("a") == 10, "set() on an existing key should update the value and refresh it"
    assert c.get("b") is None, "'b' should have been evicted"


def test_ttl(m):
    """Entries expire after ttl seconds"""
    clock = Clock()
    c = m.TTLCache(5, 30, clock)
    c.set("a", 1)
    clock.now += 29
    assert c.get("a") == 1, "the entry should still be alive after 29 of 30 seconds"
    clock.now += 2
    assert c.get("a") is None, "the entry should have expired after 31 seconds"


def test_len(m):
    """len() counts only live entries; delete() removes"""
    clock = Clock()
    c = m.TTLCache(5, 10, clock)
    c.set("a", 1)
    c.set("b", 2)
    c.delete("a")
    c.delete("missing")
    assert len(c) == 1, f"len() should be 1 after deleting 'a', got {len(c)}"
    clock.now += 11
    assert len(c) == 0, f"len() should be 0 once everything expired, got {len(c)}"


def test_stats(m):
    """hits and misses count get() outcomes, expired reads are misses"""
    clock = Clock()
    c = m.TTLCache(5, 10, clock)
    c.set("a", 1)
    c.get("a")
    c.get("a")
    c.get("b")
    clock.now += 20
    c.get("a")
    assert (c.hits, c.misses) == (2, 2), f"expected 2 hits and 2 misses, got {c.hits} and {c.misses}"
```

## Takeaway
This is the core of Redis's `maxmemory-policy allkeys-lru` plus `EXPIRE`, and of `functools.lru_cache`. Injecting the clock is what made it testable: time is a dependency like any other.
