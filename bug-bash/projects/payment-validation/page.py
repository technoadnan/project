"""Turns a snapshot into the page. Locked: the grader uses its own copy."""

LABELS = {"number": "Card number", "name": "Name", "month": "Month", "year": "Year", "cvv": "Security code"}


def render(snapshot):
    """The page as plain text."""
    rows = []
    for name, field in snapshot["fields"].items():
        value = "*" * len(field["value"]) if name == "cvv" else field["value"]
        rows.append(f"{LABELS[name]:<14}[{value:<22}] {field['error'] or ''}".rstrip())
    rows.append("( Pay )" if snapshot["can_submit"] else "( Pay ) is disabled")
    return "\n".join(rows)
