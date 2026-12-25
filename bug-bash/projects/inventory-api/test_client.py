"""Scratch file: poke at the API with `python test_client.py`."""

from api import make_app
from minimongo import Database

if __name__ == "__main__":
    app = make_app(Database(), {"t1": "ada", "t2": "bob"})
    ada, bob = (app.client({"Authorization": f"Bearer {token}"}) for token in ("t1", "t2"))
    lamp = ada.post("/items", json={"sku": "A-1", "name": "Lamp", "quantity": 3}).json()
    print("created: ", lamp)
    address = f"/items/{lamp['id']}"
    for client, quantity in ((ada, 4), (ada, 9), (bob, 0)):
        answer = client.patch(address, json={"version": 1, "quantity": quantity})
        print("changed: ", answer.status, answer.json())
    print("read:    ", ada.get(address).json())
    again = ada.post("/items", json={"sku": "A-1", "name": "Another lamp", "quantity": 1})
    print("same SKU:", again.status, again.json())
    print("all:     ", ada.get("/items").json())
