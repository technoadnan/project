"""Verify every bug pattern, then bundle them for the browser.

For each patterns/<id>.py this checks that:

  * every broken program passes at least one of its checks and fails another;
  * its solution passes all of them, and every replaced piece occurs once;
  * every tag belongs to exactly one pattern (the bugs of the exercises name a
    tag, and the page's search finds a pattern by its tags, too);
  * the projects and rules it names exist;
  * every pattern comes back in an exercise and in a project, and every exercise
    and every project has a pattern.

Then writes assets/patterns/index.js (names and clues, for the home page) and
assets/patterns/all.json (everything, for patterns.html).

Usage: python3 bug-bash/tools/build_patterns.py [id ...] [-v]
Naming ids only verifies those and writes nothing.
"""

import json
import os
import runpy
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")
sys.path[:0] = [HERE, os.path.join(ROOT, "projects", "_lib")]
import practice  # noqa: E402
import racecheck  # noqa: E402
import build_exercises  # noqa: E402
import build_projects  # noqa: E402

PATTERNS = os.path.join(ROOT, "patterns")
OUT = os.path.join(ROOT, "assets", "patterns")
FIELDS = {"name", "idea", "clues", "test", "tags", "rules", "example", "problems"}
EXAMPLE = {"file", "story", "code", "checks", "look", "suspect", "test", "fix", "why"}
PROBLEM = {"title", "level", "file", "story", "code", "checks", "hint", "fix", "why"}
ROW = ("setup", "call", "want", "raises", "ok", "got", "error", "endless", "line")


class BuildError(Exception):
    pass


def need(ok, message):
    if not ok:
        raise BuildError(message)


def fields(item, wanted, where):
    need(set(item) == wanted, f"{where}: missing {sorted(wanted - set(item))}, unknown {sorted(set(item) - wanted)}")


def repair(code, fix, where):
    for old, new in fix:
        need(code.count(old) == 1, f"{where}: this piece occurs {code.count(old)} times: {old!r}")
        need(old != new, f"{where}: this replacement changes nothing: {old!r}")
        code = code.replace(old, new)
    return code


def program(item, where):
    """Runs one program, broken and repaired. Returns what the page needs."""
    code = item["code"].strip("\n") + "\n"
    solution = repair(code, item["fix"], where)
    before = practice.run(item["file"], code, item["checks"])
    after = practice.run(item["file"], solution, item["checks"])
    for result, kind in ((before, "the code"), (after, "the solution")):
        need(not result["error"], f"{where}: {kind} can't be loaded: {result['error']}")
    need(len({row["ok"] for row in before["rows"]}) == 2, f"{where}: one check has to pass and one has to fail before the fix")
    for row in after["rows"]:
        need(row["ok"], f"{where}: with the solution, {row['call']} gives {row['got']}")
    need(all(len(line) <= 78 for line in (code + solution).split("\n")), f"{where}: a line is longer than 78 characters")
    return dict(file=item["file"], story=item["story"], code=code, checks=item["checks"], solution=solution, why=item["why"],
                rows=[{k: row[k] for k in ROW} for row in before["rows"]])


def lines_with(code, pieces, where):
    found = []
    for piece in [pieces] if isinstance(pieces, str) else pieces:
        hits = [i for i, line in enumerate(code.split("\n"), 1) if piece in line]
        need(len(hits) == 1, f"{where}: {piece!r} is in {len(hits)} lines")
        found += hits
    return sorted(set(found))


def pattern(id):
    module = {k: v for k, v in runpy.run_path(os.path.join(PATTERNS, id + ".py")).items() if not k.startswith("__")}
    fields(module, FIELDS, id)
    need(len(module["clues"]) == 3, f"{id}: three clues, please")
    need(len(module["problems"]) == 2, f"{id}: two problems, please")
    example = module["example"]
    fields(example, EXAMPLE, f"{id}, example")
    shown = program(example, f"{id}, example")
    text, pieces = example["suspect"]
    shown["look"] = example["look"]
    shown["suspect"] = dict(text=text, lines=lines_with(shown["code"], pieces, f"{id}, suspect"))
    text, snippets = example["test"]
    shown["test"] = dict(text=text, tries=[[s, practice.look(example["file"], shown["code"], s)] for s in snippets])
    problems = []
    for problem in module["problems"]:
        where = f"{id}, {problem.get('title')}"
        fields(problem, PROBLEM, where)
        need(problem["level"] in ("easy", "medium", "hard"), f"{where}: unknown level")
        problems.append({"title": problem["title"], "level": problem["level"], "hint": problem["hint"], **program(problem, where)})
    return {"id": id, **{k: module[k] for k in ("name", "idea", "clues", "test", "tags", "rules")},
            "example": shown, "problems": problems}


def places(patterns, everything):
    """Where each pattern comes back: exercises with the bug, and projects with the rule."""
    owner = {}
    for p in patterns:
        for tag in p["tags"]:
            need(tag not in owner, f"the tag {tag!r} belongs to {owner.get(tag)} and {p['id']}")
            owner[tag] = p["id"]
    bugs = {p["id"]: [] for p in patterns}
    exercises, errors = build_exercises.load_all()
    need(not errors, "\n".join(errors))
    for exercise in exercises:
        for bug, rule in zip(exercise["bugs"], exercise["rules"]):
            if bug["pattern"] in owner:
                bugs[owner[bug["pattern"]]].append(dict(slug=exercise["slug"], id=rule["id"], text=bug["description"]))
            else:
                need(not everything, f"{exercise['slug']}: no pattern has the tag {bug['pattern']!r}")
    known = {}
    for p in patterns:
        found = []
        for place in p.pop("rules"):
            slug, _, name = place.partition(":")
            if slug not in known:
                known[slug] = {r["id"]: r["text"] for r in build_projects.load(slug)["rules"]}
            need(name in known[slug], f"{p['id']}: {slug} has no rule {name!r}")
            need(slug not in [f["slug"] for f in found], f"{p['id']}: {slug} is named twice")
            found.append(dict(slug=slug, id=name, text=known[slug][name]))
        need(1 <= len(found) <= 4, f"{p['id']}: needs one to four projects")
        p["exercises"], p["projects"] = bugs[p["id"]], found
    if everything:
        without = [p["id"] for p in patterns if not p["exercises"]]
        need(not without, f"no exercise for {', '.join(without)}")
        unused = sorted(set(build_projects.slugs()) - set(known))
        need(not unused, f"no pattern for the projects {', '.join(unused)}")


def write(name, text):
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, name), "w", encoding="utf-8") as f:
        f.write(text)


def main():
    chosen = [a for a in sys.argv[1:] if not a.startswith("-")]
    racecheck.install()
    groups = runpy.run_path(os.path.join(PATTERNS, "order.py"))["GROUPS"]
    order = [id for _, ids in groups for id in ids]
    files = sorted(f[:-3] for f in os.listdir(PATTERNS) if f.endswith(".py") and f != "order.py")
    done, failed = [], []
    for id in chosen or order:
        try:
            done.append(pattern(id))
            if "-v" in sys.argv:
                print(f"ok {id}")
        except (BuildError, OSError, ValueError, SyntaxError) as exc:
            failed.append(f"{type(exc).__name__}: {exc}")
    try:
        places(done, everything=not chosen and not failed)
        need(chosen or sorted(order) == files, f"order.py and the files differ: {sorted(set(order) ^ set(files))}")
    except BuildError as exc:
        failed.append(str(exc))
    if failed:
        print("\n".join(failed))
        sys.exit(1)
    if chosen:
        print(f"{len(done)} patterns verified")
        return
    by_id = {p["id"]: p for p in done}
    index = [dict(name=name, patterns=[dict(id=i, name=by_id[i]["name"], idea=by_id[i]["idea"], clues=by_id[i]["clues"],
                                            tags=by_id[i].pop("tags"), problems=len(by_id[i]["problems"])) for i in ids])
             for name, ids in groups]
    write("index.js", "// Generated by tools/build_patterns.py. Edit the patterns/ folder, then rebuild.\n"
                      f"window.BUGBASH_PATTERNS = {json.dumps(index, indent=1, ensure_ascii=False)};\n")
    write("all.json", json.dumps(by_id, indent=1, ensure_ascii=False) + "\n")
    print(f"{len(done)} patterns verified and written, with {sum(len(p['problems']) for p in done)} problems")


if __name__ == "__main__":
    main()
