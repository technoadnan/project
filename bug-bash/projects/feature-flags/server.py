"""HTTP API for the flag store. Locked: the grader uses its own copy."""

from microweb import App

from flags import FlagExists, FlagNotFound, FlagStore, InvalidFlag

app = App("flags")
store = FlagStore()


@app.errorhandler(InvalidFlag)
def invalid(exc):
    return {"error": "invalid", "message": str(exc)}, 400


@app.errorhandler(FlagNotFound)
def not_found(exc):
    return {"error": "not_found", "message": str(exc)}, 404


@app.errorhandler(FlagExists)
def exists(exc):
    return {"error": "exists", "message": str(exc)}, 409


@app.route("/flags", methods=["POST"])
def create(req):
    return store.create(req.json()), 201


@app.route("/flags")
def list_flags(req):
    return {"flags": store.list()}


@app.route("/flags/<key>")
def get(req, key):
    return store.get(key)


@app.route("/flags/<key>", methods=["PATCH"])
def update(req, key):
    return store.update(key, req.json())


@app.route("/flags/<key>", methods=["DELETE"])
def delete(req, key):
    store.delete(key)
    return None, 204


@app.route("/flags/<key>/evaluate", methods=["POST"])
def evaluate(req, key):
    user = req.json()
    return store.evaluate(key, user if isinstance(user, dict) else {})


if __name__ == "__main__":
    store.create({"key": "dark-mode", "variants": ["off", "on"], "default": "off",
                  "rules": [{"if": [{"attribute": "plan", "op": "is", "value": "pro"}], "variant": "on"}],
                  "rollout": {"variant": "on", "percent": 25}})
    app.run()
