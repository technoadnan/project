"""Scratch file: poke at the service with `python test_client.py`."""

import os
import tempfile

from watchlists import WatchlistService

if __name__ == "__main__":
    path = os.path.join(tempfile.mkdtemp(), "try.db")
    service = WatchlistService(path)
    weekend = service.create("ada", "Weekend", [42, 7])
    other = service.create("ada", "Date night", [42])
    print("renamed:  ", service.rename("ada", weekend["id"], "Sunday"))
    print("read back:", WatchlistService(path).get("ada", weekend["id"]))
    print("remove 42 from one list:", service.remove("ada", other["id"], 42))
    print("the other list:", service.get("ada", weekend["id"])["movies"])
    service.delete("ada", other["id"])
    print("a new list:", service.create("bob", "Fresh"))
