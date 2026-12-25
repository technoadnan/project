#!/usr/bin/env python3
"""Build the Practice data from backend-dev/_exercises/*.md and prove every exercise works.

    python3 backend-dev/tools/build-exercises.py            # verify, then write the data files
    python3 backend-dev/tools/build-exercises.py --no-verify
    python3 backend-dev/tools/build-exercises.py --only 11-  # verify a subset (ids starting with it)

Verifying needs the same stack the browser runs (Pyodide 0.28.3):
    pip install "pydantic==2.10.6" "httpx==0.28.1" "anyio==4.9.0" "fastapi==0.128.0" "starlette==0.50.0"

Each exercise file looks like this:

    ---
    id: rest-crud
    lesson: 11
    title: A complete CRUD resource
    level: easy | medium | hard
    kind: api | py
    mins: 20
    summary: One line for the list.
    ---
    The task, in light Markdown.

    ## Hints        (a bullet list, revealed one at a time)
    ## Starter      (```python block: what the editor starts with)
    ## Solution     (```python block)
    ## Checks       (```python block with async/sync test_* functions, docstring = label)
    ## Try          (optional ```http blocks: ready-made requests for the request panel)
    ## Takeaway     (optional: shown once solved)

Writes assets/practice-index.js (small, used on every page) and assets/practice-data.js.
"""
import asyncio
import html
import json
import pathlib
import re
import sys

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(ROOT / "assets" / "py"))
sys.dont_write_bytecode = True  # keep assets/py free of __pycache__

LEVELS = ("easy", "medium", "hard")
KINDS = ("api", "py")


# ---------------------------------------------------------------- light Markdown

def inline(text):
    parts = re.split(r"(`[^`]+`)", text)
    out = []
    for part in parts:
        if part.startswith("`") and part.endswith("`") and len(part) > 1:
            out.append("<code>" + html.escape(part[1:-1], quote=False) + "</code>")
            continue
        s = html.escape(part, quote=False)
        s = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", s)
        s = re.sub(r"(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])", r"<em>\1</em>", s)
        s = re.sub(r"\[([^\]]+)\]\(([^)\s]+)\)", lambda m: f'<a href="{html.escape(m.group(2))}">{m.group(1)}</a>', s)
        out.append(s)
    return "".join(out)


def markdown(src):
    lines = src.strip("\n").splitlines()
    out, i = [], 0
    while i < len(lines):
        line = lines[i]
        if not line.strip():
            i += 1
            continue
        fence = re.match(r"^```(\w*)\s*$", line)
        if fence:
            body = []
            i += 1
            while i < len(lines) and not lines[i].startswith("```"):
                body.append(lines[i])
                i += 1
            i += 1
            lang = fence.group(1) or "text"
            out.append(f'<pre><code class="lang-{lang}">' + html.escape("\n".join(body), quote=False) + "</code></pre>")
            continue
        heading = re.match(r"^(#{3,4})\s+(.*)$", line)
        if heading:
            out.append(f"<h{len(heading.group(1))}>{inline(heading.group(2))}</h{len(heading.group(1))}>")
            i += 1
            continue
        if re.match(r"^\s*([-*]|\d+\.)\s+", line):
            ordered = bool(re.match(r"^\s*\d+\.", line))
            items = []
            while i < len(lines) and lines[i].strip():
                m = re.match(r"^\s*([-*]|\d+\.)\s+(.*)$", lines[i])
                if m:
                    items.append(m.group(2))
                elif items:
                    items[-1] += " " + lines[i].strip()
                i += 1
            tag = "ol" if ordered else "ul"
            out.append(f"<{tag}>" + "".join(f"<li>{inline(t)}</li>" for t in items) + f"</{tag}>")
            continue
        if line.startswith("|") and i + 1 < len(lines) and re.match(r"^\|[\s:|-]+\|\s*$", lines[i + 1]):
            def cells(row):
                return [c.strip() for c in row.strip().strip("|").split("|")]

            head = cells(line)
            i += 2
            rows = []
            while i < len(lines) and lines[i].startswith("|"):
                rows.append(cells(lines[i]))
                i += 1
            out.append(
                "<table><thead><tr>" + "".join(f"<th>{inline(c)}</th>" for c in head) + "</tr></thead><tbody>"
                + "".join("<tr>" + "".join(f'<td data-h="{html.escape(h)}">{inline(c)}</td>' for h, c in zip(head, r)) + "</tr>" for r in rows)
                + "</tbody></table>"
            )
            continue
        if line.startswith(">"):
            body = []
            while i < len(lines) and lines[i].startswith(">"):
                body.append(lines[i][1:].strip())
                i += 1
            out.append('<div class="px-note">' + markdown("\n".join(body)) + "</div>")
            continue
        para = []
        while i < len(lines) and lines[i].strip() and not re.match(r"^(```|#{3,4}\s|\s*([-*]|\d+\.)\s|>|\|)", lines[i]):
            para.append(lines[i].strip())
            i += 1
        out.append("<p>" + inline(" ".join(para)) + "</p>")
    return "\n".join(out)


# ---------------------------------------------------------------- parsing an exercise file

def fenced(section, lang, path, name):
    blocks = re.findall(r"^```" + lang + r"\s*\n(.*?)^```\s*$", section, re.S | re.M)
    if not blocks:
        raise SystemExit(f"{path.name}: section '{name}' needs a ```{lang} block")
    return blocks


def parse(path):
    text = path.read_text()
    m = re.match(r"^---\n(.*?)\n---\n(.*)$", text, re.S)
    if not m:
        raise SystemExit(f"{path.name}: missing front matter")
    meta = {}
    for line in m.group(1).splitlines():
        if line.strip():
            k, _, v = line.partition(":")
            meta[k.strip()] = v.strip()
    body = m.group(2)
    pieces = re.split(r"^## (\w+)\s*$", body, flags=re.M)
    task, sections = pieces[0], {}
    for name, content in zip(pieces[1::2], pieces[2::2]):
        sections[name.lower()] = content
    for key in ("id", "lesson", "title", "level", "kind", "mins", "summary"):
        if key not in meta:
            raise SystemExit(f"{path.name}: front matter needs '{key}'")
    if meta["level"] not in LEVELS or meta["kind"] not in KINDS:
        raise SystemExit(f"{path.name}: bad level or kind")
    for key in ("starter", "solution", "checks"):
        if key not in sections:
            raise SystemExit(f"{path.name}: missing section '## {key.title()}'")
    ex = {
        "id": meta["id"],
        "lesson": meta["lesson"].zfill(2),
        "title": meta["title"],
        "level": meta["level"],
        "kind": meta["kind"],
        "mins": int(meta["mins"]),
        "summary": meta["summary"],
        "task": markdown(task),
        "starter": fenced(sections["starter"], "python", path, "Starter")[0].rstrip() + "\n",
        "solution": fenced(sections["solution"], "python", path, "Solution")[0].rstrip() + "\n",
        "checks": fenced(sections["checks"], "python", path, "Checks")[0],
        "hints": [],
        "tries": [],
        "takeaway": markdown(sections["takeaway"]) if "takeaway" in sections else "",
    }
    if "hints" in sections:
        ex["hints"] = [inline(h) for h in re.findall(r"^\s*-\s+(.*)$", sections["hints"], re.M)]
    if "try" in sections:
        for block in fenced(sections["try"], "http", path, "Try"):
            lines = block.rstrip("\n").splitlines()
            label = ""
            if lines and lines[0].startswith("#"):
                label = lines.pop(0)[1:].strip()
            method, _, target = lines[0].partition(" ")
            headers, i = [], 1
            while i < len(lines) and lines[i].strip():
                k, _, v = lines[i].partition(":")
                headers.append([k.strip(), v.strip()])
                i += 1
            body = "\n".join(lines[i + 1:]) if i < len(lines) else ""
            ex["tries"].append({"label": label or f"{method} {target.strip()}", "method": method.upper(), "path": target.strip(), "headers": headers, "body": body})
    return ex


# ---------------------------------------------------------------- verifying

def verify(ex):
    import bdcheck

    problems = []
    names = bdcheck.labels(ex["checks"])
    if len(names) < 2:
        problems.append("needs at least two checks")
    good = asyncio.run(bdcheck.grade(ex["solution"], ex["checks"]))
    if good["error"] or good["passed"] != good["total"]:
        problems.append("solution fails: " + json.dumps(good["error"] or [c for c in good["checks"] if not c["ok"]], indent=1)[:2400])
    bad = asyncio.run(bdcheck.grade(ex["starter"], ex["checks"]))
    if bad["error"]:
        problems.append("starter errors while loading: " + bad["error"]["msg"])
    elif bad["passed"] == bad["total"]:
        problems.append("starter already passes every check")
    return names, good, bad, problems


def main():
    args = sys.argv[1:]
    check = "--no-verify" not in args
    only = args[args.index("--only") + 1] if "--only" in args else None
    lessons = set(re.findall(r'\{ id: "(\d+)"', (ROOT / "assets" / "lessons.js").read_text()))
    files = sorted((ROOT / "_exercises").glob("*.md"))
    exercises, seen, failed = [], set(), 0
    for path in files:
        ex = parse(path)
        if ex["id"] in seen:
            raise SystemExit(f"{path.name}: duplicate id {ex['id']}")
        if ex["lesson"] not in lessons:
            raise SystemExit(f"{path.name}: unknown lesson {ex['lesson']}")
        seen.add(ex["id"])
        if check and (only is None or path.name.startswith(only) or ex["id"].startswith(only)):
            names, good, bad, problems = verify(ex)
            ms = sum(c.get("ms", 0) for c in good["checks"])
            mark = "FAIL" if problems else "ok  "
            print(f"{mark} {path.name:<40} {good['passed']}/{good['total']} solution, {bad['passed']}/{bad['total']} starter, {ms:.0f} ms")
            for p in problems:
                print("     - " + p)
            failed += bool(problems)
        else:
            import bdcheck
            names = bdcheck.labels(ex["checks"])
        ex["names"] = names
        exercises.append(ex)
    if failed:
        raise SystemExit(f"{failed} exercise(s) failed verification; nothing written.")
    if only:
        print("verified a subset; nothing written.")
        return
    index = [{k: ex[k] for k in ("id", "lesson", "title", "level", "kind", "mins", "summary")} | {"n": len(ex["names"])} for ex in exercises]
    data = {ex["id"]: {k: ex[k] for k in ("task", "hints", "starter", "solution", "checks", "names", "tries", "takeaway")} for ex in exercises}
    head = "/* Generated by tools/build-exercises.py from _exercises/*.md. Do not edit by hand. */\n"
    (ROOT / "assets" / "practice-index.js").write_text(head + "window.BD_PRACTICE = " + json.dumps(index, ensure_ascii=False, separators=(",", ":")) + ";\n")
    (ROOT / "assets" / "practice-data.js").write_text(head + "window.BD_PRACTICE_DATA = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n")
    size = sum((ROOT / "assets" / f).stat().st_size for f in ("practice-index.js", "practice-data.js")) // 1024
    print(f"wrote {len(exercises)} exercises across {len({e['lesson'] for e in exercises})} lessons ({size} KB)")


if __name__ == "__main__":
    main()
