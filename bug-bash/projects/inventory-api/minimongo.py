"""An in-memory stand-in for MongoDB. Locked: the grader uses its own copy.

It has the few methods of pymongo that the inventory needs, and they behave in
the same way. Two things are worth knowing:

* insert_one() adds the `_id` to the document before it talks to the database.
* find_one_and_update() returns the document as it was BEFORE the update,
  unless you ask for ReturnDocument.AFTER.
"""

import copy
import itertools
import re
import threading


class PyMongoError(Exception):
    pass


class ConnectionFailure(PyMongoError):
    pass


class DuplicateKeyError(PyMongoError):
    pass


class InvalidId(ValueError):
    pass


class ReturnDocument:
    BEFORE, AFTER = False, True


class ObjectId:
    """The id of a document: 24 characters from 0-9 and a-f."""

    _numbers = itertools.count(1)

    def __init__(self, text=None):
        if text is None:
            text = f"65a0{next(self._numbers):020x}"
        if not isinstance(text, (str, ObjectId)) or not re.fullmatch("[0-9a-fA-F]{24}", str(text)):
            raise InvalidId(f"{text!r} is not a valid ObjectId")
        self._text = str(text).lower()

    def __str__(self):
        return self._text

    def __repr__(self):
        return f"ObjectId({self._text!r})"

    def __eq__(self, other):
        return isinstance(other, ObjectId) and self._text == other._text

    def __hash__(self):
        return hash(self._text)


class Result:
    def __init__(self, **values):
        self.__dict__.update(values)


class Database:
    """database["items"] is a collection. Set `online` to False to pull the plug."""

    def __init__(self):
        self.online = True
        self._collections = {}

    def __getitem__(self, name):
        return self._collections.setdefault(name, Collection(self, name))


def _same(a, b):
    return a == b and isinstance(a, bool) == isinstance(b, bool)


class Collection:
    def __init__(self, database, name):
        self._database, self.name = database, name
        self._documents, self._unique = [], []
        self._lock = threading.Lock()

    def _connect(self):
        if not self._database.online:
            raise ConnectionFailure("localhost:27017: connection refused")

    def _matching(self, wanted):
        return [d for d in self._documents if all(key in d and _same(d[key], value) for key, value in wanted.items())]

    def _check_unique(self, document, ignore=None):
        for keys in self._unique:
            for other in self._documents:
                if other is not ignore and all(_same(other.get(key), document.get(key)) for key in keys):
                    raise DuplicateKeyError(f"E11000 duplicate key error collection: {self.name} index: {'_'.join(keys)}")

    def create_index(self, keys, unique=False):
        """`keys` is a name, or a list such as [("owner", 1), ("sku", 1)]."""
        with self._lock:
            self._connect()
            names = [keys] if isinstance(keys, str) else [name for name, _ in keys]
            if unique and names not in self._unique:
                self._unique.append(names)
            return "_".join(names)

    def insert_one(self, document):
        document.setdefault("_id", ObjectId())
        with self._lock:
            self._connect()
            self._check_unique(document)
            self._documents.append(copy.deepcopy(document))
            return Result(inserted_id=document["_id"])

    def find(self, wanted=None, sort=()):
        """`sort` is a list such as [("sku", 1)], with -1 for descending."""
        with self._lock:
            self._connect()
            found = copy.deepcopy(self._matching(wanted or {}))
        for key, direction in reversed(sort):
            found.sort(key=lambda document: document[key], reverse=direction < 0)
        return found

    def find_one(self, wanted=None):
        return next(iter(self.find(wanted)), None)

    def find_one_and_update(self, wanted, update, return_document=ReturnDocument.BEFORE):
        """Change the first match with {"$set": {...}, "$inc": {...}}. Returns None if there is none."""
        with self._lock:
            self._connect()
            for document in self._matching(wanted):
                before, after = copy.deepcopy(document), copy.deepcopy({**document, **update.get("$set", {})})
                for key, amount in update.get("$inc", {}).items():
                    after[key] = after.get(key, 0) + amount
                self._check_unique(after, ignore=document)
                document.update(after)
                return copy.deepcopy(after) if return_document else before
            return None

    def delete_one(self, wanted):
        with self._lock:
            self._connect()
            for document in self._matching(wanted):
                self._documents.remove(document)
                return Result(deleted_count=1)
            return Result(deleted_count=0)
