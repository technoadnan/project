"""Scratch file: rehearse the repair with `python test_client.py`. It works on a copy."""

from contextlib import closing

from app.db import SCHEMA, connect
from app.repair import repair
from app.sessions import get_session, list_sessions

NOW = 1_900_000_000

if __name__ == "__main__":
    with closing(connect(":memory:")) as db, open("data/production.sql", encoding="utf-8") as dump:
        db.executescript(SCHEMA + dump.read())
        for session in list_sessions(db, NOW):
            print(f"{session['title']:25} list {session['remaining']}  detail page {get_session(db, session['id'])['remaining']}")
        report = repair(db, NOW)
        print()
        for c in report["changes"]:
            print(f"{c['table']} {c['id']}: {c['field']} {c['before']} -> {c['after']} ({c['reason']})")
        print("overbooked sessions:", report["overbooked"])
