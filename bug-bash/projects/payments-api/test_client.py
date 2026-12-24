"""Scratch file: create accounts and restart with `python test_client.py`."""

import os
import tempfile

from accounts import AccountError, AccountStore

if __name__ == "__main__":
    path = os.path.join(tempfile.mkdtemp(), "try.db")
    store = AccountStore(path)
    ada, bob = store.create("Ada"), store.create("Bob")
    store.pay(ada["id"], 2500)
    store.pay(ada["id"], -1000)
    print(store.get(ada["id"]))
    print(store.get(bob["id"]))
    try:
        store.pay(99, 100)
    except AccountError as exc:
        print("refused:", exc)

    store = AccountStore(path)  # a restart
    print("after a restart:", store.get(ada["id"]))
    print(store.pay(bob["id"], 700), store.create("Cy"))
