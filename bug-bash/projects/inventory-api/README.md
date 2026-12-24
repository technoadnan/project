# Inventory

An HTTP API for the stock of small shops. `api.py` has the addresses, `items.py` talks to the database.

| request | answer |
| --- | --- |
| `POST /items` with `sku`, `name`, `quantity` | 201 and the item |
| `GET /items` | 200 and `{"items": [...]}`, sorted by SKU |
| `GET /items/<id>` | 200 and the item |
| `PATCH /items/<id>` with `version` and the fields to change | 200 and the item |
| `DELETE /items/<id>` | 204 |

An item looks like this. It never shows its owner.

```json
{"id": "65a000000000000000000001", "sku": "A-1", "name": "Lamp", "quantity": 3, "version": 1}
```

## Requests

- The user comes from the token in `Authorization: Bearer <token>` and from nowhere else. Without a known token the answer is 401.
- `sku` and `name` are strings that aren't blank, `quantity` is a whole number of at least 0, and `version` one of at least 1.
  Anything else is answered with 400. Texts are stored trimmed.
- A field that the API doesn't know is answered with 400. Otherwise a request could set `owner` or `version` itself.

## Items

- 201 means that the item is stored. If the database refuses it, the answer is an error.
- A SKU is unique per owner: two shops can use the same one. A unique index makes sure of it, also when two requests arrive at once.
- An item of somebody else is answered with 404, like an id that doesn't exist. An id that isn't a valid ObjectId is a 404 too, and
  never a 500.
- A new item has version 1.

## Changes

- Only the owner can change an item. For everybody else it doesn't exist: 404.
- An update names the version it is based on. Checking the version and raising it by one is a single step in the database, so only
  one of two updates with the same version succeeds.
- The answer to an update is the item as it is stored now, with its new version. Fields that weren't sent stay as they are.
- An item that doesn't exist is a 404. An item that has another version by now is a 409, and the answer contains the current version:
  `{"error": "version_conflict", "version": 4}`.
- Only the owner can delete an item. For everybody else the answer is 404, and the item stays.

## Errors of the database

- A SKU that is taken is answered with 409, and a database that can't be reached with 503.

## Files

| file | |
| --- | --- |
| `items.py` | reads and writes items in the database, with bugs |
| `api.py` | checks requests and answers them, with bugs |
| `minimongo.py` | an in-memory stand-in for MongoDB with the methods of pymongo (locked) |
| `server.py` | starts the API for two shops (locked) |
| `test_api.py` | the public tests (locked) |
| `test_client.py` | a scratch script, change it freely |
