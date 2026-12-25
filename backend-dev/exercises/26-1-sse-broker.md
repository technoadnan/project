---
id: sse-broker
lesson: 26
title: Server-sent events and replay
level: hard
kind: py
mins: 30
summary: Format SSE messages correctly and build a pub/sub broker that replays what a reconnecting client missed.
---
**Server-sent events** (SSE) push updates over a plain HTTP response that never ends. The format is text: fields like `event:`, `id:` and `data:`, one per line, with a blank line ending each event. If the connection drops, the browser reconnects and sends `Last-Event-ID`, so the server can **replay** what it missed.

**1.** `format_event(data, event=None, id=None, retry=None) -> str`:

- Write the fields in this order, each only if given: `event: <name>`, `id: <id>`, `retry: <ms>`.
- Then `data:` lines. Non-string data is JSON-encoded. Text with newlines becomes **one `data:` line per line**.
- End with a blank line, so the result ends in `\n\n`.
- `event` or `id` containing a newline → `ValueError` (it would let data inject fake fields).

**2.** `Broker(history=100)`:

- `publish(topic, data) -> id`: ids are 1, 2, 3… per topic. Keep the last `history` events per topic and deliver to every current subscriber.
- `subscribe(topic, last_event_id=None) -> asyncio.Queue`: a new queue that first receives the kept events **after** `last_event_id` (none if it's `None`), then every new event, as `(id, data)` tuples.
- `unsubscribe(topic, queue)`: stop delivering to that queue.

## Hints
- `"\n".join(f"data: {line}" for line in text.split("\n"))`.
- `collections.deque(maxlen=history)` drops the oldest events for you.
- `queue.put_nowait(item)` delivers without awaiting.

## Starter
```python
import asyncio
import json
from collections import defaultdict, deque


def format_event(data, event=None, id=None, retry=None) -> str:
    return f"data: {data}\n"


class Broker:
    def __init__(self, history: int = 100):
        self.history = history

    def publish(self, topic: str, data) -> int:
        raise NotImplementedError

    def subscribe(self, topic: str, last_event_id: int | None = None) -> asyncio.Queue:
        raise NotImplementedError

    def unsubscribe(self, topic: str, queue: asyncio.Queue) -> None:
        raise NotImplementedError
```

## Solution
```python
import asyncio
import json
from collections import defaultdict, deque


def format_event(data, event=None, id=None, retry=None) -> str:
    lines = []
    for name, value in (("event", event), ("id", id)):
        if value is not None:
            if "\n" in str(value) or "\r" in str(value):
                raise ValueError(f"{name} can't contain a newline")
            lines.append(f"{name}: {value}")
    if retry is not None:
        lines.append(f"retry: {int(retry)}")
    text = data if isinstance(data, str) else json.dumps(data)
    lines += [f"data: {line}" for line in text.split("\n")]
    return "\n".join(lines) + "\n\n"


class Broker:
    def __init__(self, history: int = 100):
        self.history = history
        self.events: dict[str, deque] = defaultdict(lambda: deque(maxlen=self.history))
        self.next_id: dict[str, int] = defaultdict(int)
        self.subscribers: dict[str, list[asyncio.Queue]] = defaultdict(list)

    def publish(self, topic: str, data) -> int:
        self.next_id[topic] += 1
        item = (self.next_id[topic], data)
        self.events[topic].append(item)
        for queue in self.subscribers[topic]:
            queue.put_nowait(item)
        return item[0]

    def subscribe(self, topic: str, last_event_id: int | None = None) -> asyncio.Queue:
        queue: asyncio.Queue = asyncio.Queue()
        if last_event_id is not None:
            for item in self.events[topic]:
                if item[0] > last_event_id:
                    queue.put_nowait(item)
        self.subscribers[topic].append(queue)
        return queue

    def unsubscribe(self, topic: str, queue: asyncio.Queue) -> None:
        if queue in self.subscribers[topic]:
            self.subscribers[topic].remove(queue)
```

## Checks
```python
def drain(q):
    out = []
    while not q.empty():
        out.append(q.get_nowait())
    return out


def test_format_basic(m):
    """A plain message is data: ... and a blank line"""
    assert m.format_event("hello") == "data: hello\n\n", f"Got {m.format_event('hello')!r}"
    got = m.format_event("x", event="price", id=7, retry=3000)
    assert got == "event: price\nid: 7\nretry: 3000\ndata: x\n\n", f"Fields go in the order event, id, retry, data. Got {got!r}"


def test_format_multiline_json(m):
    """Multi-line text gets one data: line per line; objects become JSON"""
    assert m.format_event("line one\nline two") == "data: line one\ndata: line two\n\n", f"Got {m.format_event('line one' + chr(10) + 'line two')!r}"
    assert m.format_event({"price": 42}) == 'data: {"price": 42}\n\n', f"Got {m.format_event({'price': 42})!r}"


def test_format_injection(m):
    """Newlines in event or id are rejected"""
    raises(ValueError, m.format_event, "x", event="update\ndata: fake")
    raises(ValueError, m.format_event, "x", id="1\nevent: admin")


async def test_publish_deliver(m):
    """Subscribers get new events with increasing ids"""
    b = m.Broker()
    q1, q2 = b.subscribe("prices"), b.subscribe("prices")
    assert b.publish("prices", {"btc": 1}) == 1
    assert b.publish("prices", {"btc": 2}) == 2
    expected = [(1, {"btc": 1}), (2, {"btc": 2})]
    assert drain(q1) == expected and drain(q2) == expected, "Every subscriber gets every event, as (id, data)"
    other = b.subscribe("news")
    b.publish("prices", {"btc": 3})
    assert drain(other) == [], "Topics are separate"
    assert b.publish("news", "hi") == 1, "Ids count per topic"


async def test_replay(m):
    """A reconnecting client gets what it missed, then new events"""
    b = m.Broker()
    for i in range(1, 6):
        b.publish("chat", f"msg {i}")
    assert drain(b.subscribe("chat")) == [], "Without last_event_id there's no replay"
    q = b.subscribe("chat", last_event_id=3)
    b.publish("chat", "msg 6")
    assert drain(q) == [(4, "msg 4"), (5, "msg 5"), (6, "msg 6")], "Replay events after id 3, then deliver new ones"


async def test_history_and_unsubscribe(m):
    """History is capped and unsubscribed queues get nothing"""
    b = m.Broker(history=3)
    for i in range(1, 11):
        b.publish("t", i)
    assert drain(b.subscribe("t", last_event_id=0)) == [(8, 8), (9, 9), (10, 10)], "Only the last `history` events are kept"
    q = b.subscribe("t")
    b.unsubscribe("t", q)
    b.publish("t", 11)
    assert drain(q) == [], "An unsubscribed queue must not receive events"
```

## Takeaway
SSE is often all you need for live dashboards, notifications and progress bars: it's plain HTTP, works through most proxies and the browser reconnects for you. Reach for WebSockets when the client must also send a stream of messages back.
