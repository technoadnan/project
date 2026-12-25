import unittest

from api import make_app
from minimongo import Database


class ApiTests(unittest.TestCase):
    def setUp(self):
        app = make_app(Database(), {"t1": "ada", "t2": "bob"})
        self.ada = app.client({"Authorization": "Bearer t1"})
        self.bob = app.client({"Authorization": "Bearer t2"})
        self.guest = app.client()

    def add(self, sku="A-1", quantity=3):
        answer = self.ada.post("/items", json={"sku": sku, "name": "Lamp", "quantity": quantity})
        self.assertEqual(answer.status, 201)
        return answer.json()

    def test_create_and_read(self):
        item = self.add()
        self.assertEqual({**item, "id": "-"}, {"id": "-", "sku": "A-1", "name": "Lamp", "quantity": 3, "version": 1})
        self.assertEqual(self.ada.get(f"/items/{item['id']}").json(), item)

    def test_list_and_delete(self):
        first, second = self.add("B-2"), self.add("A-1")
        self.assertEqual(self.ada.get("/items").json(), {"items": [second, first]})
        self.assertEqual(self.bob.get("/items").json(), {"items": []})
        self.assertEqual(self.ada.delete(f"/items/{first['id']}").status, 204)
        self.assertEqual(self.ada.get("/items").json(), {"items": [second]})

    def test_needs_a_token(self):
        self.assertEqual(self.guest.get("/items").status, 401)
        self.assertEqual(self.guest.get("/items", headers={"Authorization": "Bearer t9"}).status, 401)

    def test_update(self):
        item = self.add()
        answer = self.ada.patch(f"/items/{item['id']}", json={"version": 1, "quantity": 5})
        self.assertEqual(answer.status, 200)
        self.assertEqual(answer.json(), {**item, "quantity": 5, "version": 2})

    def test_old_version(self):
        item = self.add()
        self.ada.patch(f"/items/{item['id']}", json={"version": 1, "quantity": 5})
        self.assertEqual(self.ada.patch(f"/items/{item['id']}", json={"version": 1, "quantity": 9}).status, 409)

    def test_items_are_private(self):
        item = self.add()
        self.assertEqual(self.bob.get(f"/items/{item['id']}").status, 404)


if __name__ == "__main__":
    unittest.main()
