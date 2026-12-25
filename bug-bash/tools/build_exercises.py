"""Verify every Bug Bash exercise, then bundle it for the workspace.

An exercise is a small program with a few bugs. Its folder, exercises/<slug>/, has

    exercise.json           the task and its rules, the quiz, and the bugs with their fixes
    agent.py                what Rookie knows: the functions, and the rule behind every bug
    hidden/test_hidden.py   one more test for every bug, test_<bug id>
    *.py and tests/         the program with its bugs, and the tests everybody can see

This builds a project like those of build_projects.py from it, and checks that

  * the program fails exactly the tests that its bugs name;
  * with only one bug left, exactly the two tests of that bug fail;
  * with every fix, all tests pass and the code gets full marks for quality;
  * the real pytest gives the same result as the page for every test and version;
  * main.py runs, and the command in the README shows one of the bugs.

Then writes assets/exercises/<slug>.json and index.js.

Usage: python3 bug-bash/tools/build_exercises.py [slug ...] [-v]
Naming slugs verifies and rebuilds only those.
--renders prints every version as JSON, for tools/check_studio.mjs.
"""

import ast
import json
import os
import runpy
import shlex
import subprocess
import sys
import tempfile
import textwrap
import xml.etree.ElementTree
from concurrent.futures import ThreadPoolExecutor

import build_projects as kit
from build_projects import BuildError, read, unit

ROOT = os.path.join(kit.HERE, "..")
EXERCISES = os.path.join(ROOT, "exercises")
PATTERNS = os.path.join(ROOT, "patterns")
OUT = os.path.join(ROOT, "assets", "exercises")
LEVELS = ["easy", "medium", "hard"]
COUNT = {1: "one", 2: "two", 3: "three", 4: "four", 5: "five"}
FIELDS = {"title", "difficulty", "minutes", "summary", "brief", "quiz", "bugs", "spec"}
BUG = {"title", "file", "test", "description", "hints", "explain", "fix", "pattern"}


def rule(id, unit, number, say, naive, match, ask, like):
    """The rule of the README behind one bug, by its number there. The bugs come in the same order."""
    return dict(id=id, unit=unit, text=number, say=say, naive=naive, match=match, ask=ask, bait=None, like=like)


def need(ok, message):
    if not ok:
        raise BuildError(message)


# ------------------------------------------------------------------ loading
def slugs():
    return sorted(s for s in os.listdir(EXERCISES) if os.path.isfile(os.path.join(EXERCISES, s, "exercise.json")))


def load(slug):
    folder = os.path.join(EXERCISES, slug)
    meta = json.loads(read(os.path.join(folder, "exercise.json")))
    scope = dict(unit=unit, rule=rule)
    exec(compile(read(os.path.join(folder, "agent.py")), f"{slug}/agent.py", "exec"), scope)
    bugs, spec, rules = meta["bugs"], meta["spec"], scope["RULES"]
    need(set(meta) == FIELDS, f"[{slug}] exercise.json: check the fields {sorted(set(meta) ^ FIELDS)}")
    need(meta["difficulty"] in LEVELS, f"[{slug}] unknown difficulty")
    need(not os.path.exists(os.path.join(kit.PROJECTS, slug)), f"[{slug}] there is a project with this name")
    need([r["id"] for r in rules] == list(dict.fromkeys(r["id"] for r in rules)) and len(rules) == len(bugs),
         f"[{slug}] agent.py needs one rule for every bug")
    need(len({r["text"] for r in rules}) == len(rules), f"[{slug}] two bugs break the same rule of the README")

    files, hidden = {}, {}
    for root, dirs, names in os.walk(folder):
        dirs[:] = sorted(d for d in dirs if d not in ("__pycache__", ".pytest_cache"))
        for name in sorted(names):
            path = os.path.relpath(os.path.join(root, name), folder).replace(os.sep, "/")
            if path.startswith("hidden/"):
                hidden[path[len("hidden/"):]] = read(os.path.join(root, name))
            elif path not in ("exercise.json", "agent.py"):
                files[path] = read(os.path.join(root, name))
    modules = [f for f in files if f.endswith(".py") and "/" not in f and f not in ("main.py", "conftest.py")]
    tests = test_bodies(hidden["test_hidden.py"])
    need(set(tests) == {r["id"] for r in rules}, f"[{slug}] hidden tests and rules differ: {sorted(set(tests) ^ {r['id'] for r in rules})}")
    for bug, r in zip(bugs, rules):
        need(set(bug) == BUG and len(bug["hints"]) == 2, f"[{slug}] {bug.get('title')}: check the fields, and give two hints")
        need(bug["file"] in modules, f"[{slug}] {bug['title']}: {bug['file']} isn't a module")
        bug["id"], bug["place"] = r["id"], next((f for f, text in files.items() if f"def {bug['test']}(" in text), None)
        need(bug["place"], f"[{slug}] there is no {bug['test']}")
        r.update(title=bug["title"], text=spec["rules"][r["text"]], test=tests[r["id"]])
    for q in meta["quiz"]:
        need(set(q) == {"q", "options", "answer", "explain"} and 0 <= q["answer"] < len(set(q["options"])) == len(q["options"]),
             f"[{slug}] the quiz has a broken question: {q['q'][:50]}")

    attempt = scope["TRY"].strip()
    p = dict(slug=slug, exercise=True, kind="debug", topics=[], order=0, spec=spec, quiz=meta["quiz"], bugs=bugs,
             **{k: meta[k] for k in ("title", "difficulty", "minutes", "summary", "brief")}, attempt=attempt,
             units=scope["UNITS"], rules=rules, wordings={r["id"]: r["like"] for r in rules}, questions=[], followups=scope["FOLLOWUPS"],
             fixture=dict(imports=sorted({"import pytest", *scope.get("IMPORTS", ())}), setup=""), checks="", hidden=hidden, modules=modules,
             templates={path: template(files.pop(path), path, bugs, slug) for path in modules}, files=files,
             editable=[f for f in files if "/" not in f and f != "conftest.py"] + ["QUESTIONS.quiz"],
             scripts=[dict(id="main.py", argv=["main.py"], on="solution")]
             + [dict(id=on, argv=shlex.split(attempt)[1:], on=on) for on in ("starter", "solution")])
    p["files"].update({"OVERVIEW.md": overview(p), "README.md": readme(p), "BUGS.md": tickets(p), "QUESTIONS.quiz": quiz(p)})
    kit.check_spec(p)
    return p


def test_bodies(text):
    """{bug id: the lines of its hidden test, without the docstring}"""
    found, lines = {}, text.split("\n")
    for node in ast.parse(text).body:
        if isinstance(node, ast.FunctionDef):
            need(ast.get_docstring(node), f"{node.name} needs a docstring, which is its title in the report")
            found[node.name[len("test_"):]] = textwrap.dedent("\n".join(lines[node.body[1].lineno - 1:node.end_lineno]))
    return found


def template(text, path, bugs, slug):
    """A file as a template of projectkit.py: the fix of every bug becomes a switch over whole lines."""
    lines, switches = text.split("\n"), []
    for bug in bugs:
        for edit in bug["fix"] if bug["file"] == path else ():
            need(text.count(edit["find"]) == 1, f"[{slug}] {bug['title']}: this occurs {text.count(edit['find'])} times in {path}: {edit['find']!r}")
            start = text.index(edit["find"])
            end = start + len(edit["find"])
            first, stop = text.rfind("\n", 0, start) + 1, end if text[end - 1] == "\n" else text.index("\n", end) + 1
            off, on = text[first:stop].split("\n")[:-1], (text[first:start] + edit["replace"] + text[end:stop]).split("\n")[:-1]
            at = text.count("\n", 0, first)
            while off and on and off[0] == on[0]:
                off, on, at = off[1:], on[1:], at + 1
            while off and on and off[-1] == on[-1]:
                off, on = off[:-1], on[:-1]
            switches.append((at, at + len(off), {"k": "if", "f": bug["id"], **{k: ["\n".join(v)] if v else [] for k, v in (("on", on), ("off", off))}}))
    nodes, done = [], 0
    for start, stop, node in sorted(switches, key=lambda s: s[:2]):
        need(start >= done, f"[{slug}] two fixes change the same lines of {path}")
        nodes += (["\n".join(lines[done:start])] if start > done else []) + [node]
        done = stop
    nodes.append("\n".join(lines[done:]))
    need(kit.render(nodes, [], {}) == text, f"[{slug}] {path}: more than two empty lines in a row, or one after a line with a colon")
    return nodes


# ---------------------------------------------------- the files for reading
def overview(p):
    return f"""# {p['title']}

## Background

{p['brief']}

## Task

This code has {COUNT[len(p['bugs'])]} bugs, and every one of them makes a test fail. `BUGS.md` has a ticket for each. Find the line behind the symptom, repair it there, and keep everything else working. The tests are locked.

`README.md` has the rules. When you submit, a few more tests try the same rules with other values, so a change that only fits the test you see isn't enough.

## Five Steps That Work

1. Run the tests, and read what the failing one expects.
2. Follow the traceback from the test into the code.
3. Say in one sentence what goes wrong, before you change anything.
4. Repair the cause, with a small change that is right for every input.
5. Run all the tests again, not only the one you were after.
"""


def readme(p):
    spec = p["spec"]
    tests = sorted(f for f in p["files"] if f.startswith("tests/") and f.endswith(".py"))
    rows = [*spec["files"].items(), *((t, "The tests (locked)") for t in tests), ("conftest.py", "Lets the tests import the modules (locked)")]
    known = {*p["templates"], *p["files"]}
    need({name for name, _ in rows} == known, f"[{p['slug']}] the files of the spec: {sorted({name for name, _ in rows} ^ known)}")
    return "\n".join([
        f"# {p['title']}", "", spec["task"], "", "## Rules", "", *(f"{i}. {text}" for i, text in enumerate(spec["rules"], 1)), "",
        "## Example", "", "```", spec["example"]["call"], "→ " + spec["example"]["result"], "```", "",
        "## Files", "", "| file | |", "| --- | --- |", *(f"| `{name}` | {text} |" for name, text in rows), "",
        "## In the terminal", "", "```", "python -m pytest -v", "python main.py", p["attempt"], "```", ""])


def tickets(p):
    n = len(p["bugs"])
    parts = [f"# Bugs\n\n{COUNT[n].capitalize()} tickets, one for each bug. The test of a ticket fails until its bug is fixed."]
    parts += [f"## Bug {i}: {b['title']}\n\n{b['description']}\n\nTest: `{b['test']}` in `{b['place']}`" for i, b in enumerate(p["bugs"], 1)]
    return "\n\n".join(parts) + "\n"


def quiz(p):
    return json.dumps({"questions": [{"id": f"q{i}", "question": q["q"], "options": q["options"]}
                                     for i, q in enumerate(p["quiz"], 1)]}, indent=2, ensure_ascii=False) + "\n"


# ----------------------------------------------------------------- checking
def real_pytest(p, files):
    """{test id: status} of the real pytest, for the visible and the hidden tests."""
    with tempfile.TemporaryDirectory() as folder:
        for path, text in {**files, **p["hidden"]}.items():
            os.makedirs(os.path.dirname(os.path.join(folder, path)), exist_ok=True)
            with open(os.path.join(folder, path), "w", encoding="utf-8") as f:
                f.write(text)
        report = os.path.join(folder, "report.xml")
        ran = subprocess.run([sys.executable, "-B", "-m", "pytest", "-q", "-p", "no:cacheprovider", "-p", "no:anyio", "--junitxml", report],
                             cwd=folder, capture_output=True, text=True, timeout=100)
        need(ran.returncode in (0, 1), f"[{p['slug']}] pytest stopped:\n{ran.stdout[-2000:]}{ran.stderr[-1000:]}")
        found = {}
        for case in xml.etree.ElementTree.parse(report).getroot().iter("testcase"):
            bad = any(child.tag in ("failure", "error") for child in case)
            found[f"{case.get('classname')}.{case.get('name')}"] = "failed" if bad else "passed"
        return found


def verify(p, verbose=False):
    line = kit.verify(p, verbose)
    slug, bugs, ran = p["slug"], p["bugs"], p["result"]["variants"]
    visible = {t["name"]: t["id"] for t in ran["starter"]["public"]["tests"]}
    owner = {}
    for number, bug in enumerate(bugs, 1):
        own = {visible[bug["test"]], f"test_hidden.test_{bug['id']}"}
        failed = set(kit.failures(ran[f"no:{bug['id']}"], "hidden"))
        need(failed == own, f"[{slug}] with only {bug['title']!r} left, these fail: {sorted(failed)}, and not {sorted(own)}")
        owner.update({test: number for test in own})
    failed = set(kit.failures(ran["starter"], "hidden"))
    need(failed == set(owner), f"[{slug}] at the start, these fail: {sorted(failed)}, and not {sorted(owner)}")
    for name, files in kit.variants(p).items():
        ours = {t["id"]: "passed" if t["status"] == "passed" else "failed" for t in ran[name]["hidden"]["tests"]}
        real = real_pytest(p, files)
        differ = sorted(t for t in {**ours, **real} if ours.get(t) != real.get(t))
        need(not differ, f"[{slug}] {name}: pytest and the page don't agree about {[(t, real.get(t), ours.get(t)) for t in differ]}")
    before, after = p["result"]["scripts"]["starter"], p["result"]["scripts"]["solution"]
    need(before["code"] != 124 and before["output"] != after["output"], f"[{slug}] {p['attempt']} shows no bug: {before['output']!r}")
    # The report shows the tests bug by bug, and then the ones that passed from the start.
    at = {t["id"]: i for i, t in enumerate(p["hidden_tests"])}
    for test in p["hidden_tests"]:
        n = owner.get(test["id"])
        test["group"] = f"Bug {n}: {bugs[n - 1]['title']}" if n else "What worked before"
    p["hidden_tests"].sort(key=lambda t: (owner.get(t["id"], 99), t["id"].startswith("test_hidden."), at[t["id"]]))
    if verbose:
        line += f"\n      {p['attempt']}\n      {before['output'].strip().splitlines()[-1]!r} → {after['output'].strip().splitlines()[-1]!r}"
    return line


# ----------------------------------------------------------------- bundling
def patterns():
    """{tag: the pattern that it belongs to}"""
    found = {}
    for name in sorted(os.listdir(PATTERNS)):
        if name.endswith(".py") and name != "order.py":
            module = runpy.run_path(os.path.join(PATTERNS, name))
            found.update({tag: {"id": name[:-3], "name": module["name"]} for tag in module["tags"]})
    return found


def bundle(p, tags):
    for bug in p["bugs"]:
        need(bug["pattern"] in tags, f"[{p['slug']}] no pattern has the tag {bug['pattern']!r}")
    kit.bundle(p, OUT, (
        {"exercise": True, "questions": len(p["quiz"]), "attempt": p["attempt"],
         "bugs": [{k: b[k] for k in ("id", "title", "test", "place", "description")} for b in p["bugs"]],
         "quiz": [{k: q[k] for k in ("q", "options")} for q in p["quiz"]]},
        {"bugs": [{"file": b["file"], "hints": b["hints"], "explain": b["explain"], "pattern": tags[b["pattern"]]} for b in p["bugs"]],
         "quiz": [{k: q[k] for k in ("answer", "explain")} for q in p["quiz"]]}))


def card(p):
    return {**{k: p[k] for k in ("slug", "order", "title", "difficulty", "minutes", "summary", "brief")},
            "bugs": [{k: b[k] for k in ("title", "pattern")} for b in p["bugs"]], "questions": len(p["quiz"])}


def load_all():
    """Every exercise that can be loaded, in the order of the page, and what is wrong with the others."""
    found, errors = [], []
    for slug in slugs():
        try:
            found.append(load(slug))
        except Exception as exc:
            errors.append(str(exc) if isinstance(exc, BuildError) else f"[{slug}] {type(exc).__name__}: {exc}")
    found.sort(key=lambda p: (LEVELS.index(p["difficulty"]), p["title"]))
    for number, p in enumerate(found, 1):
        p["order"] = number
    return found, errors


def main(argv):
    wanted = [a.strip("/").split("/")[-1] for a in argv if not a.startswith("-")]
    unknown = set(wanted) - set(slugs())
    if unknown:
        sys.exit(f"no such exercise: {', '.join(sorted(unknown))}")
    if "--renders" in argv:
        print(json.dumps({slug: kit.renders(load(slug)) for slug in wanted or slugs()}))
        return 0
    os.makedirs(OUT, exist_ok=True)
    everything, errors = load_all()
    tags, todo = patterns(), [p for p in everything if not wanted or p["slug"] in wanted]

    def work(p):
        try:
            line = verify(p, "-v" in argv)
            bundle(p, tags)
            return line, None
        except Exception as exc:
            return None, str(exc) if isinstance(exc, BuildError) else f"[{p['slug']}] {type(exc).__name__}: {exc}"

    good = []
    with ThreadPoolExecutor(max_workers=os.cpu_count() or 2) as pool:
        for p, (line, error) in zip(todo, pool.map(work, todo)):
            if line:
                print(line)
                good.append(p)
            else:
                errors.append(error)
    with open(os.path.join(OUT, "index.js"), "w", encoding="utf-8") as f:
        f.write("// Generated by tools/build_exercises.py. Edit the exercises/ folders, then rebuild.\n")
        f.write("window.BUGBASH_EXERCISES = " + json.dumps([card(p) for p in everything], ensure_ascii=False, indent=1) + ";\n")
    for error in errors:
        print("\nFAILED " + error)
    print(f"\n{len(good)} of {len(wanted or slugs())} exercises verified, with {sum(len(p['bugs']) for p in good)} bugs")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
