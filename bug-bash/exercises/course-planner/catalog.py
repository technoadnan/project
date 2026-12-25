def parse_catalog(text):
    """Read a catalog file with one course per line.

        CODE | CREDITS | PREREQ, PREREQ, ...

    Blank lines and lines starting with # are skipped. The prerequisite
    field may be empty.
    """
    catalog = {}
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        code, credits, prereqs = [part.strip() for part in line.split("|")]
        catalog[code] = {
            "credits": int(credits),
            "prereqs": [p for p in prereqs.split(",") if p],
        }
    return catalog


def check_catalog(catalog):
    """Raise ValueError for unknown prerequisites or prerequisite cycles."""
    for code, course in catalog.items():
        for p in course["prereqs"]:
            if p not in catalog:
                raise ValueError(f"{code} needs unknown course {p}")

    state = {}

    def visit(code):
        if state.get(code) == "active":
            raise ValueError(f"prerequisite cycle through {code}")
        if state.get(code) == "done":
            return
        state[code] = "active"
        for p in catalog[code]["prereqs"]:
            visit(p)
        state[code] = "done"

    for code in sorted(catalog):
        visit(code)
