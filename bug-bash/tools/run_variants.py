"""Helper process for build_projects.py: runs many versions of one project.

Reads {"slug", "public": [...], "hidden": {...}, "variants": [{"id", "files"}],
"scripts": [{"id", "argv", "on": variant}], "quality": {...}} on stdin and prints
the results as JSON.
"""

import json
import os
import signal
import sys
import tempfile
import time

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "projects", "_lib"))

import racecheck  # noqa: E402
import runner  # noqa: E402

LIMIT = 25    # seconds for one version of one project


class TimeUp(BaseException):
    pass


def _alarm(*_):
    raise TimeUp()


def main():
    job = json.load(sys.stdin)
    if not job.get("real_threads"):
        racecheck.install()
    runner.BASE = tempfile.mkdtemp(prefix="bugbash-")
    signal.signal(signal.SIGALRM, _alarm)
    out = {"variants": {}, "scripts": {}}
    for variant in job["variants"]:
        started = time.time()
        signal.setitimer(signal.ITIMER_REAL, LIMIT, 1)
        entry = {}
        try:
            entry["public"] = runner.run_tests(job["slug"], variant["files"], job["public"])
            entry["hidden"] = runner.run_hidden(job["slug"], variant["files"], job["hidden"], job["visible"])
            if job.get("extra"):
                entry["extra"] = runner.run_hidden(job["slug"], variant["files"], job["extra"])
        except TimeUp:
            entry["timeout"] = True
        finally:
            signal.setitimer(signal.ITIMER_REAL, 0)
        entry["seconds"] = round(time.time() - started, 2)
        out["variants"][variant["id"]] = entry
    files = {variant["id"]: variant["files"] for variant in job["variants"]}
    for script in job["scripts"]:
        signal.setitimer(signal.ITIMER_REAL, LIMIT, 1)
        try:
            ran = runner.run_script(job["slug"], files[script["on"]], script["argv"])
        except TimeUp:
            ran = {"code": 124, "output": "timed out"}
        finally:
            signal.setitimer(signal.ITIMER_REAL, 0)
        out["scripts"][script["id"]] = {**ran, "on": script["on"]}
    if job.get("quality"):
        import quality
        out["quality"] = quality.grade(**job["quality"])
    sys.stdout.write(json.dumps(out))
    sys.stdout.flush()
    os._exit(0)


if __name__ == "__main__":
    main()
