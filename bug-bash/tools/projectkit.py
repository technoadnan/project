"""Annotated source templates for Bug Bash projects.

One template renders to the starter code, the reference solution, every
"one rule missing" mutant used to check the hidden tests, and the edits the
in-page agent makes. Directives are comments on lines of their own:

    #@if FLAG            the block for a rule that is implemented
    #@bait               (optional) a plausible but wrong fix
    #@else               (optional) the block without the rule
    #@end

    #@wrap FLAG          the next line is a header such as "with self._lock:";
                         without the flag the header goes and its body dedents

    #@todo UNIT          body of a function the learner writes; the starter
    #@end                shows "raise NotImplementedError" instead

    #@hide UNIT[,UNIT]   helper code that only exists once a unit is written
    #@end

parse() turns a template into a small JSON tree. render() below and
assets/studio/template.js both walk that tree, so the parser exists once.
"""

import re

DIRECTIVE = re.compile(r"^(\s*)#@(\w+)\s*(.*?)\s*$")
OFF, BAIT, ON = "off", "bait", "on"


class TemplateError(Exception):
    pass


def parse(text, name="template"):
    lines = text.split("\n")
    pos = 0

    def fail(message, at):
        raise TemplateError(f"{name}:{at + 1}: {message}")

    def block(stop):
        """Nodes up to (not including) a directive named in stop."""
        nonlocal pos
        nodes, chunk = [], []

        def flush():
            if chunk:
                nodes.append("\n".join(chunk))
                chunk.clear()

        while pos < len(lines):
            m = DIRECTIVE.match(lines[pos])
            if not m:
                chunk.append(lines[pos])
                pos += 1
                continue
            indent, kind, arg = m.groups()
            if kind in stop:
                flush()
                return nodes
            start = pos
            pos += 1
            flush()
            if kind == "if":
                node = {"k": "if", "f": arg, "on": block({"bait", "else", "end"})}
                while True:
                    if pos >= len(lines):
                        fail(f"#@if {arg} is never closed", start)
                    kind2 = DIRECTIVE.match(lines[pos]).group(2)
                    pos += 1
                    if kind2 == "end":
                        break
                    node["bait" if kind2 == "bait" else "off"] = block({"bait", "else", "end"})
                nodes.append(node)
            elif kind in ("todo", "hide"):
                body = block({"end"})
                if pos >= len(lines):
                    fail(f"#@{kind} {arg} is never closed", start)
                pos += 1
                if kind == "todo":
                    nodes.append({"k": "todo", "u": arg, "i": indent, "body": body})
                else:
                    nodes.append({"k": "hide", "u": [u.strip() for u in arg.split(",")], "body": body})
            elif kind == "wrap":
                head = lines[pos]
                pos += 1
                depth = len(head) - len(head.lstrip())
                # The body is every following line indented deeper than the header.
                first = pos
                end = pos
                while pos < len(lines):
                    line = lines[pos]
                    if line.strip():
                        if len(line) - len(line.lstrip()) <= depth:
                            break
                        end = pos + 1
                    pos += 1
                pos = end
                inner = parse("\n".join(lines[first:end]), f"{name} (wrap at line {start + 1})")
                nodes.append({"k": "wrap", "f": arg, "head": head, "body": inner})
            else:
                fail(f"unknown directive #@{kind}", start)
        flush()
        return nodes

    nodes = block(set())
    return nodes


def dedent4(text):
    return "\n".join(line[4:] if line.startswith("    ") else line for line in text.split("\n"))


def _walk(nodes, units, flags):
    out = []
    for node in nodes:
        if isinstance(node, str):
            out.append(node)
            continue
        kind = node["k"]
        if kind == "if":
            state = flags.get(node["f"], OFF)
            if state == ON:
                part = node["on"]
            elif state == BAIT and "bait" in node:
                part = node["bait"]
            else:
                part = node.get("off", [])
            out.extend(_walk(part, units, flags))
        elif kind == "wrap":
            body = _walk(node["body"], units, flags)
            if flags.get(node["f"], OFF) == ON:
                out.append(node["head"])
                out.extend(body)
            else:
                out.extend(dedent4(part) for part in body)
        elif kind == "todo":
            if node["u"] in units:
                out.extend(_walk(node["body"], units, flags))
            else:
                out.append(node["i"] + "raise NotImplementedError")
        elif kind == "hide":
            if any(u in units for u in node["u"]):
                out.extend(_walk(node["body"], units, flags))
    return out


def tidy(text):
    text = re.sub(r"\n{4,}", "\n\n\n", text)             # at most two blank lines
    text = re.sub(r"\n{3,}(?=[ \t])", "\n\n", text)       # one before indented code
    text = re.sub(r"(:\n)\n+(?=[ \t])", r"\1", text)      # none right after a header
    return text.strip("\n") + "\n"


def render(nodes, units, flags):
    """units: iterable of unit names written so far. flags: {flag: "on"|"bait"}."""
    return tidy("\n".join(_walk(nodes, set(units), dict(flags))))


def names(nodes):
    """(units, flags, flags that have a bait) used anywhere in a template."""
    units, flags, baits = set(), set(), set()

    def visit(items):
        for node in items:
            if isinstance(node, str):
                continue
            if node["k"] == "todo":
                units.add(node["u"])
            elif node["k"] == "hide":
                units.update(node["u"])
            else:
                flags.add(node["f"])
                if "bait" in node:
                    baits.add(node["f"])
            for key in ("on", "bait", "off", "body"):
                visit(node.get(key, []))

    visit(nodes)
    return units, flags, baits
