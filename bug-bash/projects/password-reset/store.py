"""The boundary to the database. Locked: it belongs to another team.

`load` hands out a copy of a row. Nothing changes in the database until `save` is called with it.
"""

import copy
import hashlib
import secrets


def make_hash(password):
    """Kept simple for this exercise. Real services use a slow hash such as scrypt or Argon2."""
    salt = secrets.token_hex(8)
    return f"{salt}:{hashlib.sha256((salt + password).encode()).hexdigest()}"


def matches(password, stored):
    salt, digest = stored.split(":")
    return secrets.compare_digest(hashlib.sha256((salt + password).encode()).hexdigest(), digest)


def new_user(email, password):
    return {"email": email, "password": make_hash(password), "reset": None}


class UserStore:
    def __init__(self, users=()):
        self._rows = {user["email"]: copy.deepcopy(user) for user in users}

    def load(self, email):
        """A copy of the user, or None."""
        return copy.deepcopy(self._rows.get(email))

    def save(self, user):
        """Store the user. The caller keeps its own copy."""
        self._rows[user["email"]] = copy.deepcopy(user)
