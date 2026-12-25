"""HTTP API on a small demo folder. Locked: the grader uses its own copy."""

import os
import tempfile

from microweb import App, HTTPError

from dedup import Deduplicator

app = App("dedup")
root = os.path.join(tempfile.mkdtemp(), "demo")
FILES = {"inbox/plan.txt": b"Plan B\n" * 40, "inbox/plan (1).txt": b"Plan B\n" * 40, "inbox/notes.txt": b"call Ada\n",
         "archive/2030/plan.txt": b"Plan B\n" * 40, "archive/2030/song.txt": b"la la la\n"}
for name, data in FILES.items():
    os.makedirs(os.path.dirname(os.path.join(root, name)), exist_ok=True)
    with open(os.path.join(root, name), "wb") as f:
        f.write(data)


@app.route("/scans", methods=["POST"])
def scan(req):
    body = req.json()
    folders = body.get("folders") if isinstance(body, dict) else None
    if not isinstance(folders, list) or not all(f in ("inbox", "archive") for f in folders):
        raise HTTPError(400, "invalid", "folders is a list with inbox, archive or both")
    report = Deduplicator().run([os.path.join(root, f) for f in folders])
    report["groups"] = [[os.path.relpath(path, root) for path in group] for group in report["groups"]]
    return report


if __name__ == "__main__":
    app.run()
