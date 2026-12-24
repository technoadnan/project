"""Turns a snapshot into the page. Locked: the grader uses its own copy."""


def render(snapshot):
    """The page as plain text."""
    buttons = [f"[{f['name']} {f['count']}]" if f["active"] else f" {f['name']} {f['count']} " for f in snapshot["filters"]]
    rows = ["  ".join(buttons), ""]
    for item in snapshot["items"]:
        rows.append(f"{item['date']:<8}{item['location']:<28}{item['amount']:>12}")
    if snapshot["message"]:
        rows.append(snapshot["message"])
    return "\n".join(rows)
