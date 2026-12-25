---
id: consistent-hashing
lesson: 22
title: Consistent hashing
level: hard
kind: py
mins: 30
summary: Spread keys over cache nodes so adding a node moves only a small share of them.
---
With 4 cache servers, `hash(key) % 4` picks a server. Add a fifth and `% 5` sends almost **every** key somewhere new: the cache empties and the database takes the full load. **Consistent hashing** fixes that: adding a node moves only about `1/n` of the keys.

The idea: place nodes at points on a ring of hash values. A key goes to the first node clockwise from its own hash. Each node gets `vnodes` points (virtual nodes) so the load evens out.

Implement `HashRing(nodes=(), vnodes=100)`:

- `hash_of(text)`: the first 8 bytes of `md5(text)` as an integer (done for you)
- `add(node)`: put `vnodes` points for it on the ring, at `hash_of(f"{node}#{i}")` for `i` in `0..vnodes-1`
- `remove(node)`: take its points off
- `get(key)`: the node owning the first point **at or after** `hash_of(key)`, wrapping around to the start. Raise `LookupError` on an empty ring.
- `nodes`: the set of node names

## Hints
- Keep a sorted list of point hashes and a dict from point hash to node.
- `bisect.bisect_left(points, h)` finds the first point `>= h`; if it equals `len(points)`, wrap to `0`.
- `bisect.insort` keeps the list sorted as you add.

## Starter
```python
import bisect
import hashlib


def hash_of(text: str) -> int:
    return int.from_bytes(hashlib.md5(text.encode()).digest()[:8], "big")


class HashRing:
    def __init__(self, nodes=(), vnodes: int = 100):
        self.vnodes = vnodes
        self.nodes: set[str] = set()
        for node in nodes:
            self.add(node)

    def add(self, node: str) -> None:
        self.nodes.add(node)

    def remove(self, node: str) -> None:
        self.nodes.discard(node)

    def get(self, key: str) -> str:
        nodes = sorted(self.nodes)
        return nodes[hash_of(key) % len(nodes)]  # the modulo approach
```

## Solution
```python
import bisect
import hashlib


def hash_of(text: str) -> int:
    return int.from_bytes(hashlib.md5(text.encode()).digest()[:8], "big")


class HashRing:
    def __init__(self, nodes=(), vnodes: int = 100):
        self.vnodes = vnodes
        self.nodes: set[str] = set()
        self.points: list[int] = []
        self.owner: dict[int, str] = {}
        for node in nodes:
            self.add(node)

    def add(self, node: str) -> None:
        if node in self.nodes:
            return
        self.nodes.add(node)
        for i in range(self.vnodes):
            h = hash_of(f"{node}#{i}")
            self.owner[h] = node
            bisect.insort(self.points, h)

    def remove(self, node: str) -> None:
        if node not in self.nodes:
            return
        self.nodes.discard(node)
        for i in range(self.vnodes):
            h = hash_of(f"{node}#{i}")
            if self.owner.get(h) == node:
                del self.owner[h]
                self.points.pop(bisect.bisect_left(self.points, h))

    def get(self, key: str) -> str:
        if not self.points:
            raise LookupError("The ring has no nodes")
        i = bisect.bisect_left(self.points, hash_of(key))
        if i == len(self.points):
            i = 0
        return self.owner[self.points[i]]
```

## Checks
```python
from collections import Counter

KEYS = [f"user:{i}" for i in range(4000)]
NODES = ["cache-a", "cache-b", "cache-c", "cache-d"]


def owners(ring):
    return {k: ring.get(k) for k in KEYS}


def test_basic(m):
    """get() returns a node and is deterministic"""
    ring = m.HashRing(NODES)
    assert ring.nodes == set(NODES)
    assert ring.get("user:1") in NODES
    assert owners(ring) == owners(m.HashRing(NODES)), "Two rings with the same nodes must agree on every key"
    raises(LookupError, m.HashRing().get, "x")


def test_ring_walk(m):
    """A key goes to the first point at or after its hash"""
    ring = m.HashRing(["solo"], vnodes=1)
    assert ring.get("anything") == "solo"
    ring = m.HashRing(["a", "b"], vnodes=1)
    ha, hb = m.hash_of("a#0"), m.hash_of("b#0")
    first, second = ("a", "b") if ha < hb else ("b", "a")
    low, high = min(ha, hb), max(ha, hb)
    probe = next(k for k in (f"k{i}" for i in range(10000)) if low < m.hash_of(k) <= high)
    assert ring.get(probe) == second, "A key between two points belongs to the next point clockwise"
    wrap = next(k for k in (f"w{i}" for i in range(10000)) if m.hash_of(k) > high)
    assert ring.get(wrap) == first, "A key past the last point wraps around to the first"


def test_balance(m):
    """Virtual nodes spread keys evenly"""
    counts = Counter(owners(m.HashRing(NODES, vnodes=100)).values())
    shares = {n: counts[n] / len(KEYS) for n in NODES}
    assert all(0.15 <= s <= 0.35 for s in shares.values()), f"Each of 4 nodes should get roughly 25%, got { {n: round(s, 2) for n, s in shares.items()} }"


def test_add_moves_little(m):
    """Adding a node moves about 1/n of keys, all to the new node"""
    ring = m.HashRing(NODES)
    before = owners(ring)
    ring.add("cache-e")
    after = owners(ring)
    moved = [k for k in KEYS if before[k] != after[k]]
    assert all(after[k] == "cache-e" for k in moved), "When a node is added, keys may only move to the new node"
    share = len(moved) / len(KEYS)
    assert 0.1 <= share <= 0.3, f"Adding a 5th node should move about 20% of keys, moved {share:.0%}"


def test_remove(m):
    """Removing a node only moves that node's keys"""
    ring = m.HashRing(NODES)
    before = owners(ring)
    ring.remove("cache-b")
    after = owners(ring)
    assert "cache-b" not in after.values(), "Removed nodes get no keys"
    changed = [k for k in KEYS if before[k] != after[k]]
    assert all(before[k] == "cache-b" for k in changed), "Only keys that lived on the removed node may move"
    assert ring.nodes == {"cache-a", "cache-c", "cache-d"}
```

## Takeaway
DynamoDB, Cassandra, memcached clients and many load balancers use this trick. The `vnodes` knob trades memory for balance, and giving a bigger server more virtual nodes gives it a bigger share of the keys.
