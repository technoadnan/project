---
id: layered-transfer
lesson: 10
title: Controller, service, repository
level: medium
kind: api
mins: 25
summary: Move business rules out of the route, raise domain errors, and map them to HTTP in one place.
---
A route handler that parses HTTP, checks business rules **and** touches storage is hard to test and hard to change. Split it:

- **Repository**: storage only. `get(id)`, `save(account)`.
- **Service**: business rules. Knows nothing about HTTP. Raises **domain errors**.
- **Controller** (the route): parse the request, call the service, shape the response.

Finish `AccountService` and wire it up:

- `balance(account_id)` returns the balance, or raises `NotFound`.
- `transfer(from_id, to_id, amount)`:
  - `amount` must be positive and the accounts different, else `InvalidTransfer`
  - both accounts must exist, else `NotFound`
  - the sender needs enough money, else `InsufficientFunds`
  - on success, move the money and return both new balances as `{"from": ..., "to": ...}`
- Map errors to HTTP **once**, with an exception handler: `NotFound` → `404`, `InsufficientFunds` → `409`, `InvalidTransfer` → `422`. The body is `{"error": "<code>", "message": "<text>"}`, where `code` is the error class's `code` attribute.

## Hints
- All three errors inherit from `DomainError`, so one `@app.exception_handler(DomainError)` covers them. Give each class a `status` and a `code`.
- The service must work without FastAPI: no `HTTPException` in it. The checks call it directly.

## Starter
```python
from dataclasses import dataclass

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel


# ---- domain errors
class DomainError(Exception):
    status = 400
    code = "error"


class NotFound(DomainError):
    pass


class InsufficientFunds(DomainError):
    pass


class InvalidTransfer(DomainError):
    pass


# ---- repository: storage only
@dataclass
class Account:
    id: int
    owner: str
    balance: int  # cents


class AccountRepo:
    def __init__(self, accounts):
        self._rows = {a.id: a for a in accounts}

    def get(self, account_id):
        return self._rows.get(account_id)

    def save(self, account):
        self._rows[account.id] = account


# ---- service: business rules, no HTTP
class AccountService:
    def __init__(self, repo):
        self.repo = repo

    def balance(self, account_id):
        raise NotImplementedError

    def transfer(self, from_id, to_id, amount):
        raise NotImplementedError


# ---- controller: HTTP only
app = FastAPI()
service = AccountService(AccountRepo([Account(1, "ada", 10_000), Account(2, "bob", 500)]))


class TransferIn(BaseModel):
    from_id: int
    to_id: int
    amount: int


@app.get("/accounts/{account_id}/balance")
def get_balance(account_id: int):
    return {"balance": service.balance(account_id)}


@app.post("/transfers")
def create_transfer(data: TransferIn):
    return service.transfer(data.from_id, data.to_id, data.amount)
```

## Solution
```python
from dataclasses import dataclass

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel


# ---- domain errors
class DomainError(Exception):
    status = 400
    code = "error"


class NotFound(DomainError):
    status = 404
    code = "not_found"


class InsufficientFunds(DomainError):
    status = 409
    code = "insufficient_funds"


class InvalidTransfer(DomainError):
    status = 422
    code = "invalid_transfer"


# ---- repository: storage only
@dataclass
class Account:
    id: int
    owner: str
    balance: int  # cents


class AccountRepo:
    def __init__(self, accounts):
        self._rows = {a.id: a for a in accounts}

    def get(self, account_id):
        return self._rows.get(account_id)

    def save(self, account):
        self._rows[account.id] = account


# ---- service: business rules, no HTTP
class AccountService:
    def __init__(self, repo):
        self.repo = repo

    def _get(self, account_id):
        account = self.repo.get(account_id)
        if account is None:
            raise NotFound(f"Account {account_id} doesn't exist")
        return account

    def balance(self, account_id):
        return self._get(account_id).balance

    def transfer(self, from_id, to_id, amount):
        if amount <= 0:
            raise InvalidTransfer("Amount must be positive")
        if from_id == to_id:
            raise InvalidTransfer("Can't transfer to the same account")
        sender, receiver = self._get(from_id), self._get(to_id)
        if sender.balance < amount:
            raise InsufficientFunds(f"Account {from_id} has {sender.balance}, needs {amount}")
        sender.balance -= amount
        receiver.balance += amount
        self.repo.save(sender)
        self.repo.save(receiver)
        return {"from": sender.balance, "to": receiver.balance}


# ---- controller: HTTP only
app = FastAPI()
service = AccountService(AccountRepo([Account(1, "ada", 10_000), Account(2, "bob", 500)]))


@app.exception_handler(DomainError)
async def domain_error(request: Request, exc: DomainError):
    return JSONResponse({"error": exc.code, "message": str(exc)}, status_code=exc.status)


class TransferIn(BaseModel):
    from_id: int
    to_id: int
    amount: int


@app.get("/accounts/{account_id}/balance")
def get_balance(account_id: int):
    return {"balance": service.balance(account_id)}


@app.post("/transfers")
def create_transfer(data: TransferIn):
    return service.transfer(data.from_id, data.to_id, data.amount)
```

## Checks
```python
def fresh(m):
    return m.AccountService(m.AccountRepo([m.Account(1, "ada", 1000), m.Account(2, "bob", 50)]))


def test_service_rules(m):
    """The service works on its own, without HTTP"""
    s = fresh(m)
    assert s.balance(1) == 1000, f"balance(1) should be 1000, got {s.balance(1)}"
    assert s.transfer(1, 2, 300) == {"from": 700, "to": 350}, "transfer(1, 2, 300) should return {'from': 700, 'to': 350}"
    assert s.balance(2) == 350


def test_domain_errors(m):
    """The service raises domain errors, not HTTP errors"""
    s = fresh(m)
    raises(m.NotFound, s.balance, 99)
    raises(m.NotFound, s.transfer, 1, 99, 10)
    raises(m.InsufficientFunds, s.transfer, 2, 1, 51)
    raises(m.InvalidTransfer, s.transfer, 1, 2, 0)
    raises(m.InvalidTransfer, s.transfer, 1, 2, -5)
    raises(m.InvalidTransfer, s.transfer, 1, 1, 10)
    assert (s.balance(1), s.balance(2)) == (1000, 50), "A failed transfer must not change any balance"


async def test_api_ok(c):
    """POST /transfers moves money"""
    r = await c.post("/transfers", json={"from_id": 1, "to_id": 2, "amount": 2500})
    assert r.status_code == 200, f"Expected 200, got {r.status_code}: {r.text[:200]}"
    assert r.json() == {"from": 7500, "to": 3000}, f"Got {r.json()}"
    r = await c.get("/accounts/2/balance")
    assert r.json() == {"balance": 3000}, f"Got {r.json()}"


async def test_api_errors(c):
    """Domain errors become 404, 409 and 422 with a JSON error code"""
    cases = [
        ({"from_id": 1, "to_id": 9, "amount": 10}, 404, "not_found"),
        ({"from_id": 2, "to_id": 1, "amount": 99_999}, 409, "insufficient_funds"),
        ({"from_id": 1, "to_id": 2, "amount": 0}, 422, "invalid_transfer"),
    ]
    for body, status, code in cases:
        r = await c.post("/transfers", json=body)
        assert r.status_code == status, f"{body} should be {status}, got {r.status_code}"
        data = r.json()
        assert data.get("error") == code, f"{body} should have error {code!r}, got {data}"
        assert isinstance(data.get("message"), str) and data["message"], "Include a human-readable message"
    r = await c.get("/accounts/77/balance")
    assert r.status_code == 404 and r.json().get("error") == "not_found", f"Unknown account balance should be 404 not_found, got {r.status_code} {r.text}"


def test_no_http_in_service(m):
    """The service doesn't know about HTTP"""
    import inspect
    src = inspect.getsource(m.AccountService)
    assert "HTTPException" not in src and "status_code" not in src, "Keep HTTP out of the service: raise domain errors and map them in an exception handler"
```

## Try
```http
POST /transfers
Content-Type: application/json

{"from_id": 1, "to_id": 2, "amount": 2500}
```

```http
POST /transfers
Content-Type: application/json

{"from_id": 2, "to_id": 1, "amount": 99999}
```

## Takeaway
Now the rules can be unit-tested in microseconds, reused by a CLI or a queue worker, and the HTTP mapping lives in one handler. Swapping the in-memory repo for Postgres changes one class and nothing else.
