---
id: sse-endpoint
lesson: 26
title: Stream live order updates
level: hard
kind: api
mins: 25
summary: An SSE endpoint with StreamingResponse that replays missed events and ends when the order is delivered.
---
The broker from the last exercise is in the starter, finished. Now put it behind HTTP.

- `POST /orders/{id}/status` with `{"status": "..."}` publishes `{"status": ...}` to topic `order-<id>` (already done).
- `GET /orders/{id}/events` streams events:
  - `Content-Type: text/event-stream` and `Cache-Control: no-cache`
  - each event is `format_event(data, event="status", id=<id>)`
  - it starts with the history after `Last-Event-ID` (a request header). With no header, it replays **everything**, so a client that connects late still sees the current status
  - then it waits for new events, and **ends** after sending a `delivered` status
  - it unsubscribes when the stream ends

## Hints
- `StreamingResponse(generator(), media_type="text/event-stream", headers={"Cache-Control": "no-cache"})`.
- The generator: `queue = broker.subscribe(topic, last_id)`, then loop `event_id, data = await queue.get()`, `yield format_event(...)`, `break` on delivered. Unsubscribe in a `finally`.
- Replay everything by passing `last_event_id=0`.

## Starter
```python
import asyncio
import json
from collections import defaultdict, deque

from fastapi import FastAPI, Header
from fastapi.responses import StreamingResponse
from pydantic import BaseModel


def format_event(data, event=None, id=None) -> str:
    head = (f"event: {event}\n" if event else "") + (f"id: {id}\n" if id is not None else "")
    text = data if isinstance(data, str) else json.dumps(data)
    return head + "".join(f"data: {line}\n" for line in text.split("\n")) + "\n"


class Broker:
    def __init__(self, history: int = 100):
        self.events = defaultdict(lambda: deque(maxlen=history))
        self.next_id = defaultdict(int)
        self.subscribers = defaultdict(list)

    def publish(self, topic, data) -> int:
        self.next_id[topic] += 1
        item = (self.next_id[topic], data)
        self.events[topic].append(item)
        for q in self.subscribers[topic]:
            q.put_nowait(item)
        return item[0]

    def subscribe(self, topic, last_event_id=None) -> asyncio.Queue:
        q = asyncio.Queue()
        for item in self.events[topic]:
            if last_event_id is not None and item[0] > last_event_id:
                q.put_nowait(item)
        self.subscribers[topic].append(q)
        return q

    def unsubscribe(self, topic, q) -> None:
        if q in self.subscribers[topic]:
            self.subscribers[topic].remove(q)


app = FastAPI()
broker = Broker()


class StatusIn(BaseModel):
    status: str


@app.post("/orders/{order_id}/status")
def set_status(order_id: int, data: StatusIn):
    event_id = broker.publish(f"order-{order_id}", {"status": data.status})
    return {"id": event_id}


@app.get("/orders/{order_id}/events")
async def order_events(order_id: int, last_event_id: int | None = Header(default=None)):
    events = list(broker.events[f"order-{order_id}"])
    return [{"id": i, **data} for i, data in events]
```

## Solution
```python
import asyncio
import json
from collections import defaultdict, deque

from fastapi import FastAPI, Header
from fastapi.responses import StreamingResponse
from pydantic import BaseModel


def format_event(data, event=None, id=None) -> str:
    head = (f"event: {event}\n" if event else "") + (f"id: {id}\n" if id is not None else "")
    text = data if isinstance(data, str) else json.dumps(data)
    return head + "".join(f"data: {line}\n" for line in text.split("\n")) + "\n"


class Broker:
    def __init__(self, history: int = 100):
        self.events = defaultdict(lambda: deque(maxlen=history))
        self.next_id = defaultdict(int)
        self.subscribers = defaultdict(list)

    def publish(self, topic, data) -> int:
        self.next_id[topic] += 1
        item = (self.next_id[topic], data)
        self.events[topic].append(item)
        for q in self.subscribers[topic]:
            q.put_nowait(item)
        return item[0]

    def subscribe(self, topic, last_event_id=None) -> asyncio.Queue:
        q = asyncio.Queue()
        for item in self.events[topic]:
            if last_event_id is not None and item[0] > last_event_id:
                q.put_nowait(item)
        self.subscribers[topic].append(q)
        return q

    def unsubscribe(self, topic, q) -> None:
        if q in self.subscribers[topic]:
            self.subscribers[topic].remove(q)


app = FastAPI()
broker = Broker()


class StatusIn(BaseModel):
    status: str


@app.post("/orders/{order_id}/status")
def set_status(order_id: int, data: StatusIn):
    event_id = broker.publish(f"order-{order_id}", {"status": data.status})
    return {"id": event_id}


@app.get("/orders/{order_id}/events")
async def order_events(order_id: int, last_event_id: int | None = Header(default=None)):
    topic = f"order-{order_id}"

    async def stream():
        queue = broker.subscribe(topic, last_event_id if last_event_id is not None else 0)
        try:
            while True:
                event_id, data = await queue.get()
                yield format_event(data, event="status", id=event_id)
                if data.get("status") == "delivered":
                    break
        finally:
            broker.unsubscribe(topic, queue)

    return StreamingResponse(stream(), media_type="text/event-stream", headers={"Cache-Control": "no-cache"})
```

## Checks
```python
import asyncio
import json


def parse(text):
    events = []
    for block in text.strip().split("\n\n"):
        if not block.strip():
            continue
        fields = {"data": []}
        for line in block.split("\n"):
            name, _, value = line.partition(": ")
            if name == "data":
                fields["data"].append(value)
            else:
                fields[name] = value
        fields["data"] = json.loads("\n".join(fields["data"]))
        events.append(fields)
    return events


async def publish(c, order, *statuses):
    for s in statuses:
        r = await c.post(f"/orders/{order}/status", json={"status": s})
        assert r.status_code == 200


async def stream(c, order, headers=None):
    try:
        return await asyncio.wait_for(c.get(f"/orders/{order}/events", headers=headers or {}), 2)
    except asyncio.TimeoutError:
        raise AssertionError("The stream never ended: stop after sending a 'delivered' status")


async def test_headers(c):
    """text/event-stream with Cache-Control: no-cache"""
    await publish(c, 1, "paid", "delivered")
    r = await stream(c, 1)
    assert r.headers.get("content-type", "").startswith("text/event-stream"), f"Content-Type should be text/event-stream, got {r.headers.get('content-type')!r}"
    assert r.headers.get("cache-control") == "no-cache", "Send Cache-Control: no-cache"


async def test_replay_all(c):
    """A late client gets every status, as SSE events"""
    await publish(c, 2, "paid", "shipped", "delivered")
    events = parse((await stream(c, 2)).text)
    assert [e["data"]["status"] for e in events] == ["paid", "shipped", "delivered"], f"Got {events}"
    assert [e.get("id") for e in events] == ["1", "2", "3"], "Each event needs its id"
    assert all(e.get("event") == "status" for e in events), "Each event should be named 'status'"


async def test_last_event_id(c):
    """Last-Event-ID resumes after that id"""
    await publish(c, 3, "paid", "packed", "shipped", "delivered")
    events = parse((await stream(c, 3, {"Last-Event-ID": "2"})).text)
    assert [e["data"]["status"] for e in events] == ["shipped", "delivered"], f"After Last-Event-ID 2 expected shipped, delivered; got {[e['data'] for e in events]}"


async def test_live(m, c):
    """Events published while connected arrive, and the stream ends at delivered"""
    await publish(c, 4, "paid")
    task = asyncio.create_task(stream(c, 4))
    await asyncio.sleep(0.02)
    assert not task.done(), "The stream ended before the order was delivered"
    await publish(c, 4, "shipped", "delivered")
    events = parse((await task).text)
    assert [e["data"]["status"] for e in events] == ["paid", "shipped", "delivered"], f"Got {[e['data'] for e in events]}"
    assert m.broker.subscribers["order-4"] == [], "Unsubscribe when the stream ends"
```

## Try
```http
POST /orders/1/status
Content-Type: application/json

{"status": "delivered"}
```

```http
GET /orders/1/events
```

## Takeaway
In a browser this is three lines: `new EventSource("/orders/1/events")` plus a listener for `"status"`. Reconnection and `Last-Event-ID` come free. With several servers, the broker becomes Redis pub/sub or a stream, so an event published on one server reaches clients connected to another.
