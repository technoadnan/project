"""Scratch file: try the pipeline with `python test_client.py`."""

import os
import tempfile

from dedup import Deduplicator

if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as root:
        for name, text in {"a.txt": "same", "b/a copy.txt": "same", "b/other.txt": "diff", "c.txt": "longer"}.items():
            path = os.path.join(root, name)
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "w", encoding="utf-8") as f:
                f.write(text)
        report = Deduplicator().run([root, os.path.join(root, "missing")])
        for group in report["groups"]:
            print("same content:", ", ".join(os.path.relpath(path, root) for path in group))
        print("reclaimable:", report["reclaimable"], "bytes")
        print("stats:", report["stats"])
        print("errors:", [(e["stage"], e["error"]) for e in report["errors"]])
