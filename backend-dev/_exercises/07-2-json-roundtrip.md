---
id: json-roundtrip
lesson: 07
title: Serialize by hand
level: medium
kind: py
mins: 20
summary: Turn an order with money, dates, UUIDs and enums into JSON and back, without losing anything.
---
JSON only knows strings, numbers, booleans, null, arrays and objects. Real data has **money**, **timestamps**, **ids** and **enums**. Serialization is choosing how each one travels, and deserialization is rebuilding the real types on the other side.

Write `dumps(order) -> str` and `loads(text) -> Order` for the dataclasses in the starter. On the wire:

- `UUID` → its string form
- `Status` (an `Enum`) → its value, like `"paid"`
- `datetime` → ISO 8601, like `"2024-06-01T12:30:00+00:00"`
- `Decimal` → a **string** like `"19.99"`, never a float (floats can't hold `0.10` exactly)
- `None` → `null`

`loads(dumps(order))` must give back an equal `Order`, with real `UUID`, `Status`, `datetime`, `Decimal` and `Item` objects inside.

## Hints
- `json.dumps(data, default=fn)` calls `fn` for every value it can't serialize itself. Return a string from it.
- `dataclasses.asdict(order)` turns nested dataclasses into dicts.
- On the way back, build each type explicitly: `UUID(d["id"])`, `Status(d["status"])`, `datetime.fromisoformat(...)`, `Decimal(...)`.

## Starter
```python
import json
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from decimal import Decimal
from enum import Enum
from uuid import UUID


class Status(Enum):
    PENDING = "pending"
    PAID = "paid"
    SHIPPED = "shipped"


@dataclass
class Item:
    sku: str
    qty: int
    price: Decimal


@dataclass
class Order:
    id: UUID
    status: Status
    created_at: datetime
    items: list[Item] = field(default_factory=list)
    note: str | None = None


def dumps(order: Order) -> str:
    return json.dumps(asdict(order))


def loads(text: str) -> Order:
    return Order(**json.loads(text))
```

## Solution
```python
import json
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from decimal import Decimal
from enum import Enum
from uuid import UUID


class Status(Enum):
    PENDING = "pending"
    PAID = "paid"
    SHIPPED = "shipped"


@dataclass
class Item:
    sku: str
    qty: int
    price: Decimal


@dataclass
class Order:
    id: UUID
    status: Status
    created_at: datetime
    items: list[Item] = field(default_factory=list)
    note: str | None = None


def _encode(value):
    if isinstance(value, (UUID, Decimal)):
        return str(value)
    if isinstance(value, Enum):
        return value.value
    if isinstance(value, datetime):
        return value.isoformat()
    raise TypeError(f"Can't serialize {type(value).__name__}")


def dumps(order: Order) -> str:
    return json.dumps(asdict(order), default=_encode)


def loads(text: str) -> Order:
    d = json.loads(text)
    return Order(
        id=UUID(d["id"]),
        status=Status(d["status"]),
        created_at=datetime.fromisoformat(d["created_at"]),
        items=[Item(sku=i["sku"], qty=int(i["qty"]), price=Decimal(i["price"])) for i in d.get("items", [])],
        note=d.get("note"),
    )
```

## Checks
```python
import json
from datetime import datetime, timezone
from decimal import Decimal
from uuid import UUID


def sample(m):
    return m.Order(
        id=UUID("0b8f9a52-1c1e-4a5b-9a77-0d6b3f1d2c11"),
        status=m.Status.PAID,
        created_at=datetime(2024, 6, 1, 12, 30, tzinfo=timezone.utc),
        items=[m.Item("BOOK-1", 2, Decimal("19.99")), m.Item("PEN-7", 10, Decimal("0.10"))],
    )


def test_valid_json(m):
    """dumps() returns a JSON string"""
    out = m.dumps(sample(m))
    assert isinstance(out, str), f"dumps() should return str, got {type(out).__name__}"
    json.loads(out)


def test_wire_format(m):
    """UUID, enum, datetime and Decimal travel as strings"""
    d = json.loads(m.dumps(sample(m)))
    assert d["id"] == "0b8f9a52-1c1e-4a5b-9a77-0d6b3f1d2c11", f"id should be the UUID string, got {d['id']!r}"
    assert d["status"] == "paid", f"status should be 'paid', got {d['status']!r}"
    assert datetime.fromisoformat(d["created_at"]) == datetime(2024, 6, 1, 12, 30, tzinfo=timezone.utc), f"created_at should be ISO 8601, got {d['created_at']!r}"
    prices = [i["price"] for i in d["items"]]
    assert prices == ["19.99", "0.10"], f"prices should be the strings ['19.99', '0.10'], got {prices!r}"


def test_round_trip(m):
    """loads(dumps(order)) gives back an equal Order"""
    order = sample(m)
    back = m.loads(m.dumps(order))
    assert back == order, f"Round trip changed the order:\n{back}"


def test_types(m):
    """loads() rebuilds real UUID, Status, datetime, Decimal and Item objects"""
    back = m.loads(m.dumps(sample(m)))
    assert isinstance(back.id, UUID), f"id should be a UUID, got {type(back.id).__name__}"
    assert back.status is m.Status.PAID, f"status should be Status.PAID, got {back.status!r}"
    assert isinstance(back.created_at, datetime) and back.created_at.tzinfo, "created_at should be a timezone-aware datetime"
    assert all(isinstance(i, m.Item) for i in back.items), "items should be Item objects"
    assert [str(i.price) for i in back.items] == ["19.99", "0.10"], "Decimal precision was lost (0.10 must stay 0.10)"


def test_incoming(m):
    """loads() reads JSON written by another service, including null"""
    text = '{"id": "6f1c2d3e-0000-4000-8000-000000000001", "status": "shipped", "created_at": "2024-01-02T03:04:05+00:00", "items": [], "note": null}'
    o = m.loads(text)
    assert o.status is m.Status.SHIPPED and o.items == [] and o.note is None, f"Got {o}"
```

## Takeaway
Every API boundary does this: Pydantic, Jackson and serde are generated versions of `_encode` and `loads`. The money rule is universal: send amounts as strings or integer cents, never floats.
