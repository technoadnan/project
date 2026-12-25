import unittest

from api import make_app
from minimongo import Database
from racecheck import races

TOKENS = {"t1": "ada", "t2": "bob"}


class Shop:
    """An API with its database and a client for each user."""

    def __init__(self, database=None):
        self.database = database or Database()
        self.app = make_app(self.database, TOKENS)
        self.ada = self.app.client({"Authorization": "Bearer t1"})
        self.bob = self.app.client({"Authorization": "Bearer t2"})
        self.guest = self.app.client()

    @staticmethod
    def create(client, sku="A-1", **fields):
        return client.post("/items", json={"sku": sku, "name": "Lamp", "quantity": 3, **fields})

    def change(self, client, item, version=1, **fields):
        return client.patch(f"/items/{item['id']}", json={"version": version, **fields})


class Base(unittest.TestCase):
    def setUp(self):
        self.shop = Shop()
        self.ada, self.bob, self.guest = self.shop.ada, self.shop.bob, self.shop.guest

    def add(self, sku="A-1", client=None, **fields):
        answer = self.shop.create(client or self.ada, sku, **fields)
        self.assertEqual(answer.status, 201, answer.text)
        return answer.json()

    def read(self, item, client=None):
        return (client or self.ada).get(f"/items/{item['id']}")


class Access(Base):
    """Who may do what"""

    def test_token(self):
        """Only a known bearer token counts"""
        item = self.add()
        for headers in ({}, {"X-User": "ada"}, {"Authorization": "t1"}, {"Authorization": "Basic t1"}, {"Authorization": "Bearer "},
                        {"Authorization": "Bearer t3", "X-User": "ada"}):
            for method, url in (("GET", "/items"), ("POST", "/items"), ("GET", f"/items/{item['id']}"),
                                ("PATCH", f"/items/{item['id']}"), ("DELETE", f"/items/{item['id']}")):
                self.assertEqual(self.guest.request(method, url, json={}, headers=headers).status, 401, (method, url, headers))

    def test_reading(self):
        """An item of somebody else looks like one that doesn't exist"""
        item = self.add()
        foreign, missing = self.read(item, self.bob), self.bob.get("/items/65a0ffffffffffffffffffff")
        self.assertEqual((foreign.status, foreign.json()), (404, missing.json()))
        self.assertEqual(self.bob.get("/items").json(), {"items": []})

    def test_changing(self):
        """Nobody changes an item of somebody else"""
        item = self.add()
        self.assertEqual(self.shop.change(self.bob, item, quantity=0).status, 404)
        self.assertEqual(self.read(item).json(), item)

    def test_deleting(self):
        """Nobody deletes an item of somebody else"""
        item = self.add()
        self.assertEqual(self.bob.delete(f"/items/{item['id']}").status, 404)
        self.assertEqual(self.read(item).status, 200)
        self.assertEqual([self.ada.delete(f"/items/{item['id']}").status for _ in range(2)], [204, 404])

    def test_malformed_ids(self):
        """A malformed id is a 404 for every request"""
        for item_id in ("1", "abc", "65a0fffffffffffffffffffg", "65a0"):
            statuses = [self.ada.get(f"/items/{item_id}").status, self.ada.delete(f"/items/{item_id}").status,
                        self.ada.patch(f"/items/{item_id}", json={"version": 1, "quantity": 1}).status]
            self.assertEqual(statuses, [404, 404, 404], item_id)


class Input(Base):
    """What is sent"""

    def test_values_of_new_items(self):
        """Wrong values in a new item are a 400"""
        for fields in ({"sku": ""}, {"sku": "  "}, {"sku": 5}, {"name": None}, {"name": "\n"}, {"quantity": -1}, {"quantity": "3"},
                       {"quantity": 1.5}, {"quantity": True}, {"quantity": None}):
            self.assertEqual(self.shop.create(self.ada, **fields).status, 400, fields)
        self.assertEqual(self.ada.get("/items").json(), {"items": []})
        self.assertEqual(self.add(name="  Desk lamp ", quantity=0)["name"], "Desk lamp")

    def test_values_of_changes(self):
        """Wrong values in a change are a 400"""
        item = self.add()
        for fields in ({"quantity": -1}, {"name": ""}, {"sku": None}, {"version": True}, {"version": "1"}, {"version": 0}):
            self.assertEqual(self.ada.patch(f"/items/{item['id']}", json={"version": 1, **fields}).status, 400, fields)
        self.assertEqual(self.ada.patch(f"/items/{item['id']}", json={"quantity": 5}).status, 400)
        self.assertEqual(self.read(item).json(), item)

    def test_unknown_fields(self):
        """Nobody sets the owner or the version"""
        item = self.add()
        for fields in ({"owner": "bob"}, {"version": 5}, {"_id": "x"}, {"colour": "red"}):
            self.assertEqual(self.shop.create(self.ada, "A-2", **fields).status, 400, fields)
        self.assertEqual(self.shop.change(self.ada, item, owner="bob").status, 400)
        self.assertEqual(self.bob.get("/items").json(), {"items": []})

    def test_no_object(self):
        """A body that isn't an object is a 400"""
        for body in (b"", b"{", b"[]", b'"x"', b"null"):
            self.assertEqual(self.ada.post("/items", body=body).status, 400)


class Storing(Base):
    """Storing items"""

    def test_survives_a_restart(self):
        """Items are still there for a new process"""
        item = self.add()
        self.shop.change(self.ada, item, quantity=7)
        self.assertEqual(self.read(item, Shop(self.shop.database).ada).json(), {**item, "quantity": 7, "version": 2})

    def test_no_201_without_storing(self):
        """A refused item is never a 201"""
        self.add()
        self.assertNotEqual(self.shop.create(self.ada).status, 201)
        self.shop.database.online = False
        self.assertNotEqual(self.shop.create(self.ada, "A-2").status, 201)

    def test_sku_per_owner(self):
        """Two shops can use the same SKU"""
        first, second = self.add(), self.add(client=self.bob)
        self.assertNotEqual(first["id"], second["id"])
        self.assertEqual(self.bob.get("/items").json(), {"items": [second]})

    def test_sku_taken(self):
        """A SKU that is taken is a 409, for new items and for changes"""
        self.add("A-1")
        other = self.add("A-2")
        self.assertNotIn(self.shop.create(self.ada, " A-1 ").status, (201, 500))
        self.assertEqual(self.shop.change(self.ada, other, sku="A-1").status, 409)
        self.assertEqual(self.read(other).json(), other)
        self.assertEqual(self.shop.change(self.ada, other, sku="A-2", quantity=1).status, 200)

    def test_database_is_down(self):
        """A database that can't be reached is a 503"""
        item = self.add()
        self.shop.database.online = False
        for answer in (self.ada.get("/items"), self.read(item), self.shop.change(self.ada, item, quantity=1),
                       self.ada.delete(f"/items/{item['id']}")):
            self.assertEqual(answer.status, 503)
        self.shop.database.online = True
        self.assertEqual(self.read(item).json(), item)

    def test_same_sku_at_the_same_moment(self):
        """Of two items with one SKU, one is stored"""
        def create(shop):
            return shop.create(shop.ada).status == 201

        for shop, a, b in races(Shop, create, create, limit=60):
            self.assertEqual({a, b}, {True, False})
            self.assertEqual(len(shop.ada.get("/items").json()["items"]), 1)


class Changing(Base):
    """Changing items"""

    def test_answer(self):
        """The answer shows the new state, and other fields stay"""
        item = self.add()
        self.assertEqual(self.shop.change(self.ada, item, quantity=5).json(), {**item, "quantity": 5, "version": 2})
        self.assertEqual(self.shop.change(self.ada, item, 2, name="Torch").json(), {**item, "name": "Torch", "quantity": 5, "version": 3})

    def test_old_version(self):
        """A change based on an old version doesn't happen"""
        item = self.add()
        self.shop.change(self.ada, item, quantity=5)
        for version in (1, 3):
            self.assertNotEqual(self.shop.change(self.ada, item, version, quantity=9).status, 200)
        self.assertEqual(self.read(item).json(), {**item, "quantity": 5, "version": 2})

    def test_conflict_or_missing(self):
        """Another version is a 409 with the current one, a missing item is a 404"""
        item = self.add()
        answer = self.shop.change(self.ada, item, 4, quantity=5)
        self.assertEqual((answer.status, answer.json()), (409, {"error": "version_conflict", "version": 1}))
        self.ada.delete(f"/items/{item['id']}")
        self.assertEqual(self.shop.change(self.ada, item, 1, quantity=5).status, 404)

    def test_same_version_at_the_same_moment(self):
        """Of two changes to one version, one succeeds"""
        def setup():
            shop = Shop()
            shop.item = shop.create(shop.ada).json()
            return shop

        for shop, a, b in races(setup, lambda s: s.change(s.ada, s.item, quantity=5).status == 200,
                                lambda s: s.change(s.ada, s.item, name="Torch").status == 200, limit=60):
            self.assertEqual({a, b}, {True, False})
            stored = shop.ada.get(f"/items/{shop.item['id']}").json()
            self.assertEqual(stored["version"], 2)
            self.assertIn((stored["name"], stored["quantity"]), (("Lamp", 5), ("Torch", 3)))
