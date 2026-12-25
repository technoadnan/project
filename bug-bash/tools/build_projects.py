"""Verify every Bug Bash project, then bundle it for the browser.

For each projects/<slug>/ this renders the starter, the solution and one
version per rule with only that rule missing, and checks that:

  * the starter fails some public and some hidden tests;
  * the solution passes everything and gets full marks for code quality;
  * every version with one rule missing fails at least one hidden test
    (this also tells the report which tests belong to which rule);
  * server.py and test_client.py run on the solution.

Then writes assets/projects/<slug>.json, index.js and lib.json.

Usage: python3 bug-bash/tools/build_projects.py [slug ...] [-v]
Naming slugs verifies and rebuilds only those.
--renders prints every version as JSON, for tools/check_studio.mjs.
"""

import ast
import base64
import builtins
import json
import os
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from projectkit import names, parse, render  # noqa: E402

PROJECTS = os.path.join(HERE, "..", "projects")
OUT = os.path.join(HERE, "..", "assets", "projects")
REQUIREMENTS = "# Python standard library only.\n# server.py uses microweb, a tiny web layer that comes with this site.\n"


class BuildError(Exception):
    pass


# ------------------------------------------------------- the spec.py language
def unit(id, about, match, file=None):
    """A function the learner writes or repairs."""
    return dict(id=id, about=about, match=match, file=file)


def rule(id, unit, text, say, naive, match, ask, bait=None, test=None):
    """One requirement from the README, and how the agent talks about it.

    `test` holds the lines of a test method that fails without the rule. The
    agent writes it when it is asked for a regression test.
    """
    test = "\n".join(test) if isinstance(test, (list, tuple)) else test
    return dict(id=id, unit=unit, text=text, say=say, naive=naive, match=match, ask=ask, bait=bait, test=test)


def question(text, points, model, avoid=()):
    return dict(text=text, points=list(points), model=model, avoid=[list(a) for a in avoid])


def point(label, match, weight, missing):
    return dict(label=label, match=match, weight=weight, missing=missing)


def read(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


def slugs():
    return sorted(s for s in os.listdir(PROJECTS) if os.path.isfile(os.path.join(PROJECTS, s, "spec.py")))


def load(slug):
    folder = os.path.join(PROJECTS, slug)
    scope = dict(unit=unit, rule=rule, question=question, point=point)
    exec(compile(read(os.path.join(folder, "spec.py")), f"{slug}/spec.py", "exec"), scope)
    p = scope["PROJECT"]
    p["slug"] = slug
    p.setdefault("requirements", REQUIREMENTS)
    p.setdefault("followups", [])
    p.setdefault("fixture", dict(imports=[], setup=""))
    p["templates"], p["files"], p["hidden"], p["checks"], p["wordings"] = {}, {}, {}, "", {}
    for root, dirs, files in os.walk(folder):
        dirs[:] = sorted(d for d in dirs if d != "__pycache__")
        for name in sorted(files):
            rel = os.path.relpath(os.path.join(root, name), folder).replace(os.sep, "/")
            text = read(os.path.join(root, name))
            if rel == "spec.py":
                continue
            if rel == "quality.py":
                p["checks"] = text
            elif rel == "wordings.json":
                p["wordings"] = json.loads(text)
            elif rel.startswith("hidden/"):
                p["hidden"][rel[len("hidden/"):]] = text
            elif rel.endswith(".tmpl"):
                p["templates"][rel[:-5]] = parse(text, f"{slug}/{rel}")
            else:
                p["files"][rel] = text
    p["modules"] = sorted(m for m in p["templates"] if m.endswith(".py"))
    check_spec(p)
    for r in p["rules"]:
        r["like"] = p["wordings"][r["id"]]
    p["files"]["OVERVIEW.md"] = overview(p)
    p["files"]["requirements.txt"] = p["requirements"]
    p["files"]["REFLECTION.essay"] = json.dumps(
        {"questions": [{"id": f"q{i + 1}", "question": q["text"], "answer": ""} for i, q in enumerate(p["questions"])]},
        indent=2, ensure_ascii=False) + "\n"
    return p


def overview(p):
    lines = [f"# {p['title']}", "", "## Background", "", p["background"], ""]
    if p.get("incident"):
        lines += ["## Incident", "", p["incident"], ""]
    lines += ["## Task", "", p["task"], "", "## What This Problem Tests", ""] + [f"- {t}" for t in p["tests"]]
    return "\n".join(lines) + "\n"


def told(rule_, text):
    for alt in rule_["match"]:
        parts = [alt] if isinstance(alt, str) else alt
        if all(re.search(part, text, re.I) for part in parts):
            return True
    return False


def check_spec(p):
    units, flags, baits = set(), set(), set()
    for nodes in p["templates"].values():
        u, f, b = names(nodes)
        units |= u
        flags |= f
        baits |= b
    known_units = {u["id"] for u in p["units"]}
    known_rules = {r["id"] for r in p["rules"]}
    problems = []
    if p["kind"] == "build" and units != known_units:
        problems.append(f"units in templates {sorted(units)} != units in spec {sorted(known_units)}")
    if flags != known_rules:
        problems.append(f"flags in templates but not in spec: {sorted(flags - known_rules)}; only in spec: {sorted(known_rules - flags)}")
    if set(p["wordings"]) != known_rules:
        problems.append(f"wordings.json and the rules differ in {sorted(set(p['wordings']) ^ known_rules)}")
    for r in p["rules"]:
        if r["unit"] not in known_units:
            problems.append(f"rule {r['id']} names unknown unit {r['unit']}")
        if not told(r, r["text"]):
            problems.append(f"rule {r['id']}: the agent wouldn't recognise its own README text")
        if bool(r["bait"]) != (r["id"] in baits):
            problems.append(f"rule {r['id']}: bait text and #@bait block must come together")
        for alt in r["match"]:
            for part in [alt] if isinstance(alt, str) else alt:
                re.compile(part)
    for q in p["questions"]:
        if sum(pt["weight"] for pt in q["points"]) != 100:
            problems.append(f"question weights must add up to 100: {q['text'][:50]}")
        for pt in q["points"]:
            if not re.search(pt["match"], q["model"], re.I | re.S):
                problems.append(f"the model answer misses its own point {pt['label']!r}")
    for path, text in p["files"].items():
        if path.endswith(".md") and ("{{" in text or "{%" in text):
            problems.append(f"{path}: GitHub Pages takes double braces in Markdown for a template tag, and one bad tag stops the whole site")
    if problems:
        raise BuildError(f"[{p['slug']}] " + "\n  ".join(problems))


# ---------------------------------------------------- tests the agent writes
def extra_test(p, rules):
    """test_extra.py with one test per rule, exactly as the agent writes it."""
    pytest = bool(p.get("exercise"))
    setup = p["fixture"]["setup"].strip("\n")
    used = set(re.findall(r"[A-Za-z_]\w*", setup + "\n" + "\n".join(r["test"] for r in rules)))
    std = [line for line in p["fixture"]["imports"] if re.search(r"\w+$", line)[0] in used]
    own = []
    files = version(p, [u["id"] for u in p["units"]], {})
    for path in sorted(files, key=lambda f: (f.count("/") == 0, f.lower())):
        if not path.endswith(".py") or re.search(r"(^|/)(test_\w+|server|main|conftest)\.py$", path):
            continue
        found = {a or b for a, b in re.findall(r"^(?:class|def) (\w+)|^([A-Z][A-Z_]+|\w+) = ", files[path], re.M)} & used
        if found:
            own.append(f"from {path[:-3].replace('/', '.')} import {', '.join(sorted(found))}")
    tests = [f"def test_{r['id']}_{i + 1}({'' if pytest else 'self'}):\n" + indent(r["test"]) for i, r in enumerate(rules)]
    head = "\n\n".join("\n".join(part) for part in (sorted(std if pytest else [*std, "import unittest"]), own) if part) + "\n"
    if pytest:
        return head + "".join(f"\n\n{test}\n" for test in tests)
    return f"{head}\n\nclass ExtraTests(unittest.TestCase):\n" + "\n\n".join(indent(t) for t in ([setup] if setup else []) + tests) + "\n"


def indent(text):
    return "\n".join("    " + line if line else "" for line in text.split("\n"))


# ------------------------------------------------------------- the versions
def version(p, units, flags):
    files = dict(p["files"])
    for path, nodes in p["templates"].items():
        files[path] = render(nodes, units, flags)
    return files


def public_names(p):
    return sorted(f[:-3].replace("/", ".") for f in p["files"]
                  if re.search(r"(^|/)test_\w+\.py$", f) and not f.endswith("test_client.py"))


def variants(p):
    all_units = [u["id"] for u in p["units"]]
    all_on = {r["id"]: "on" for r in p["rules"]}
    first = [] if p["kind"] == "build" else all_units
    found = {"starter": version(p, first, {}), "solution": version(p, all_units, all_on)}
    if p["kind"] == "build":
        found["naive"] = version(p, all_units, {})
    for r in p["rules"]:
        found[f"no:{r['id']}"] = version(p, all_units, {**all_on, r["id"]: "off"})
        if r["bait"]:
            found[f"bait:{r['id']}"] = version(p, all_units, {**all_on, r["id"]: "bait"})
    return found


def run(p, found, real_threads=False, python=sys.executable):
    scripts = [] if real_threads else p.get("scripts") or [
        dict(id=name, argv=[name], on="solution") for name in ("server.py", "test_client.py") if name in p["files"]]
    tested = [r for r in p["rules"] if r["test"]]
    job = {"slug": p["slug"], "public": public_names(p), "hidden": p["hidden"], "real_threads": real_threads,
           "visible": public_names(p) if p.get("exercise") else [],
           "extra": {"test_extra.py": extra_test(p, tested)} if tested else None,
           "variants": [{"id": k, "files": v} for k, v in found.items()], "scripts": scripts,
           "quality": {"files": found["solution"], "starter": found["starter"], "modules": p["modules"], "checks": p["checks"]}
           if "starter" in found else None}
    proc = subprocess.run([python, "-I", os.path.join(HERE, "run_variants.py")], input=json.dumps(job),
                          capture_output=True, text=True, timeout=600)
    if proc.returncode or not proc.stdout.startswith("{"):
        raise BuildError(f"[{p['slug']}] the test process crashed:\n{proc.stdout[-1500:]}\n{proc.stderr[-3000:]}")
    return json.loads(proc.stdout)


def failures(entry, which):
    if entry.get("timeout"):
        return ["(timed out)"]
    return [t["id"] for t in entry[which]["tests"] if t["status"] not in ("passed", "skipped")]


def loose_ends(text):
    """Names used but never defined, and self attributes used but never set."""
    tree = ast.parse(text)
    known, used = set(dir(builtins)) | {"__file__", "__name__"}, {}
    for node in ast.walk(tree):
        if isinstance(node, ast.Name):
            if isinstance(node.ctx, ast.Load):
                used.setdefault(node.id, node.lineno)
            else:
                known.add(node.id)
        elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            known.add(node.name)
        elif isinstance(node, ast.arg):
            known.add(node.arg)
        elif isinstance(node, (ast.Import, ast.ImportFrom)):
            known.update((a.asname or a.name).split(".")[0] for a in node.names)
        elif isinstance(node, ast.ExceptHandler) and node.name:
            known.add(node.name)
    loose = [f"{name} (line {line})" for name, line in used.items() if name not in known]
    for cls in [n for n in ast.walk(tree) if isinstance(n, ast.ClassDef) and not n.bases]:
        has, reads = set(), {}
        for node in ast.walk(cls):
            if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                has.add(node.name)
            elif isinstance(node, (ast.AnnAssign, ast.Assign)):
                has.update(t.id for t in (node.targets if isinstance(node, ast.Assign) else [node.target]) if isinstance(t, ast.Name))
            if isinstance(node, ast.Attribute) and isinstance(node.value, ast.Name) and node.value.id == "self":
                if isinstance(node.ctx, ast.Load):
                    reads.setdefault(node.attr, node.lineno)
                else:
                    has.add(node.attr)
        loose += [f"self.{name} (line {line})" for name, line in reads.items() if name not in has]
    return loose


def unused_imports(text):
    tree = ast.parse(text)
    names_ = {(a.asname or a.name).split(".")[0] for n in ast.walk(tree) if isinstance(n, (ast.Import, ast.ImportFrom)) for a in n.names}
    return sorted(names_ - {n.id for n in ast.walk(tree) if isinstance(n, ast.Name)})


def partial_versions(p):
    """The files as they look when only one unit has been written."""
    if p["kind"] != "build":
        return
    for u in p["units"]:
        for name, flags in (("with every rule", {r["id"]: "on" for r in p["rules"]}), ("with no rules", {})):
            yield f"{u['id']} alone {name}", version(p, [u["id"]], flags)


def source_order(p, tests):
    """Hidden tests in the order they were written, not alphabetically."""
    at = {}
    for path, text in p["hidden"].items():
        for node in ast.parse(text).body:
            for fn in node.body if isinstance(node, ast.ClassDef) else [node]:
                if isinstance(fn, ast.FunctionDef):
                    at[".".join([path[:-3]] + ([node.name] if fn is not node else []) + [fn.name])] = (path, fn.lineno)
    return sorted(tests, key=lambda t: at.get(t["id"], ("~", 0)))


def verify(p, verbose=False):
    found = variants(p)
    for name, files in partial_versions(p):
        for path in p["modules"]:
            try:
                loose = loose_ends(files[path])
            except SyntaxError as exc:
                raise BuildError(f"[{p['slug']}] {name}: {path} line {exc.lineno}: {exc.msg}\n{files[path]}")
            extra = unused_imports(files[path]) if len(p["units"]) == 1 else []
            if extra:
                raise BuildError(f"[{p['slug']}] {name}: {path} imports {', '.join(extra)} without using it")
            if loose:
                raise BuildError(f"[{p['slug']}] {name}: {path} uses {', '.join(loose)} but never defines it")
    for name, files in found.items():
        for path in p["modules"]:
            try:
                compile(files[path], path, "exec")
            except SyntaxError as exc:
                raise BuildError(f"[{p['slug']}] {name}: {path} line {exc.lineno}: {exc.msg}\n{files[path]}")
    if "naive" in found:
        for path in p["modules"]:
            extra = unused_imports(found["naive"][path])
            if extra:
                raise BuildError(f"[{p['slug']}] the naive version of {path} imports {', '.join(extra)} without using it")
    result = p["result"] = run(p, found)
    ran = result["variants"]
    problems = []

    solution = ran["solution"]
    for which in ("public", "hidden"):
        bad = failures(solution, which)
        if bad:
            text = "" if solution.get("timeout") else solution[which]["text"][-3500:]
            problems.append(f"the solution fails {which} tests {bad}\n{text}")
    if "extra" in solution and failures(solution, "extra"):
        problems.append(f"the solution fails the agent's regression tests\n{solution['extra']['text'][-2500:]}")
    if problems:
        raise BuildError(f"[{p['slug']}] " + "\n  ".join(problems))

    hidden = source_order(p, solution["hidden"]["tests"])
    order = {t["id"]: i for i, t in enumerate(hidden)}
    total_public = len(solution["public"]["tests"])
    starter_public = failures(ran["starter"], "public")
    if not starter_public:
        problems.append("the starter already passes every public test")
    if not failures(ran["starter"], "hidden"):
        problems.append("the starter already passes every hidden test")
    caught = {}
    for r in p["rules"]:
        for kind in ("no", "bait"):
            entry = ran.get(f"{kind}:{r['id']}")
            if entry is None:
                continue
            bad = failures(entry, "hidden")
            if not bad:
                problems.append(f"no hidden test notices rule {r['id']!r} {'with its bait fix' if kind == 'bait' else 'missing'}")
            caught.setdefault(r["id"], set()).update(b for b in bad if b in order)
            if r["test"] and not any(f".test_{r['id']}_" in t for t in failures(entry, "extra")):
                problems.append(f"the regression test for {r['id']!r} passes {'with its bait fix' if kind == 'bait' else 'without it'}")
    for name, script in result["scripts"].items():
        if script["code"] and script["on"] == "solution":
            problems.append(f"{name} fails on the solution:\n{script['output'][-1500:]}")
    quality = result["quality"]
    lost = [n for n in quality["notes"] if n["kind"] == "bad"]
    if lost:
        problems.append(f"the solution loses quality points: {[n['text'] for n in lost]}")
    if problems:
        raise BuildError(f"[{p['slug']}] " + "\n  ".join(problems))

    by_test = {t["id"]: [] for t in hidden}
    # A rule "owns" the tests that fail when only that rule is missing.
    for rule_id, bad in caught.items():
        for test in bad:
            by_test[test].append(rule_id)
    p["hidden_tests"] = [{"id": t["id"], "title": t["title"], "group": t["group"], "rules": by_test[t["id"]]} for t in hidden]
    p["rule_tests"] = {k: sorted(v, key=order.get) for k, v in caught.items()}
    p["public_total"] = total_public
    slow = max(e["seconds"] for e in ran.values())
    line = (f"ok  {p['slug']:30} {p['kind']:5} {len(p['rules']):2} rules {len(hidden):3} hidden tests  "
            f"starter {total_public - len(starter_public)}/{total_public} public, "
            f"{len(hidden) - len(failures(ran['starter'], 'hidden'))}/{len(hidden)} hidden")
    if "naive" in ran:
        line += (f"  naive {total_public - len(failures(ran['naive'], 'public'))}/{total_public} public, "
                 f"{len(hidden) - len(failures(ran['naive'], 'hidden'))}/{len(hidden)} hidden")
    line += f"  slowest {slow}s"
    if verbose:
        for k, v in p["rule_tests"].items():
            line += f"\n      {k}: {', '.join(t.split('.')[-1] for t in v)}"
        chatter = []
        for r in p["rules"]:
            for other in p["rules"]:
                if other is not r and told(r, other["text"]):
                    chatter.append(f"{r['id']} also matches the text of {other['id']}")
        if chatter:
            line += "\n      note: " + "; ".join(chatter)
    return line


# ----------------------------------------------------------------- bundling
def bundle(p, folder=OUT, extra=({}, {})):
    """Writes a project for the page. `extra` has what only an exercise needs, for everybody and in secret."""
    first = [] if p["kind"] == "build" else [u["id"] for u in p["units"]]
    starter = version(p, first, {})
    editable = set(p["templates"]) | {"test_client.py", "REFLECTION.essay"} | set(p.get("editable", ()))
    files = [{"path": path, "locked": path not in editable, "text": starter[path]}
             for path in sorted(starter, key=lambda f: (f.count("/") == 0, f.lower()))]
    secret = {"templates": p["templates"], "hidden": p["hidden"], "hiddenTests": p["hidden_tests"],
              "ruleTests": p["rule_tests"], "rules": p["rules"], "questions": p["questions"],
              "followups": p["followups"], "checks": p["checks"], "fixture": p["fixture"], **extra[1]}
    packed = base64.b64encode(json.dumps(secret, ensure_ascii=False, separators=(",", ":")).encode()).decode()
    data = {**card(p), "modules": p["modules"], "publicTests": public_names(p), "publicTotal": p["public_total"],
            "units": p["units"], "files": files, **extra[0], "secret": packed}
    with open(os.path.join(folder, p["slug"] + ".json"), "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")


def card(p):
    return {"slug": p["slug"], "order": p["order"], "title": p["title"], "difficulty": p["difficulty"],
            "minutes": p["minutes"], "kind": p["kind"], "warmup": bool(p.get("warmup")), "topics": p["topics"],
            "summary": p["summary"], "rules": len(p["rules"]), "questions": len(p["questions"])}


def write_shared(all_projects):
    cards = sorted((card(p) for p in all_projects), key=lambda c: c["order"])
    with open(os.path.join(OUT, "index.js"), "w", encoding="utf-8") as f:
        f.write("// Generated by tools/build_projects.py. Edit the projects/ folders, then rebuild.\n")
        f.write("window.BUGBASH_PROJECTS = " + json.dumps(cards, ensure_ascii=False, indent=1) + ";\n")
    lib = {name: read(os.path.join(PROJECTS, "_lib", name)) for name in sorted(os.listdir(os.path.join(PROJECTS, "_lib")))
           if name.endswith(".py")}
    with open(os.path.join(OUT, "lib.json"), "w", encoding="utf-8") as f:
        json.dump(lib, f, ensure_ascii=False)
        f.write("\n")


def renders(p):
    """Versions of the templates and the agent's tests, to compare with what the page makes of them."""
    first = [] if p["kind"] == "build" else [u["id"] for u in p["units"]]
    jobs = [(first, {})] + [([u["id"]], {r["id"]: "on" for r in p["rules"]}) for u in p["units"]]
    jobs += [([u["id"] for u in p["units"]], {**{r["id"]: "on" for r in p["rules"]}, **change})
             for change in [{}] + [{r["id"]: state} for r in p["rules"] for state in ("off", "bait")]]
    return {"versions": [{"units": units, "flags": flags, "files": {path: version(p, units, flags)[path] for path in p["templates"]}}
                         for units, flags in jobs],
            "tests": {r["id"]: extra_test(p, [r]) for r in p["rules"] if r["test"]}}


def main(argv):
    verbose = "-v" in argv
    wanted = [a.strip("/").split("/")[-1] for a in argv if not a.startswith("-")]
    unknown = set(wanted) - set(slugs())
    if unknown:
        sys.exit(f"no such project: {', '.join(sorted(unknown))}")
    if "--renders" in argv:
        print(json.dumps({slug: renders(load(slug)) for slug in wanted or slugs()}))
        return
    os.makedirs(OUT, exist_ok=True)
    errors, projects = [], []
    for slug in slugs():
        try:
            projects.append(load(slug))
        except Exception as exc:
            errors.append(str(exc) if isinstance(exc, BuildError) else f"[{slug}] {type(exc).__name__}: {exc}")
    todo = [p for p in projects if not wanted or p["slug"] in wanted]

    def work(p):
        try:
            line = verify(p, verbose)
            bundle(p)
            return line, None
        except BuildError as exc:
            return None, str(exc)
        except Exception as exc:
            return None, f"[{p['slug']}] {type(exc).__name__}: {exc}"

    good = 0
    with ThreadPoolExecutor(max_workers=os.cpu_count() or 2) as pool:
        for line, error in pool.map(work, todo):
            if line:
                print(line)
                good += 1
            else:
                errors.append(error)
    write_shared(projects)
    for error in errors:
        print("\nFAILED " + error)
    print(f"\n{good} of {len(wanted or slugs())} projects verified")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
