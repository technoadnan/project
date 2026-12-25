name = "Stops too early"
idea = "The code answers after the first item, although the right answer may still come."
clues = [
    "The result depends on which item comes first.",
    "Every branch inside the loop ends in `return` or `break`.",
    "The first match is taken, but a better one follows.",
]
test = "Put the right answer last. Does the code get that far?"
tags = ["early return", "first-fit vs best-fit"]
rules = ["payment-reconciliation:steps", "feature-flags:all_hold", "movie-recommendation:cut_last", "file-dedup:isolated"]

example = dict(
    file="tables.py",
    story="A table is a pair: its seats, and whether it is free. `has_table` says if a group can sit down.",
    code=r'''
def has_table(tables, people):
    """True if a free table has enough seats."""
    for seats, is_free in tables:
        if is_free and seats >= people:
            return True
        else:
            return False
    return False
''',
    checks=["has_table([(6, True), (2, True)], 4) == True", "has_table([(2, True), (6, True)], 4) == True",
            "has_table([(2, True)], 4) == False"],
    look="The same two tables, once the big one first and once last. The answer changes.",
    suspect=("Whatever the first table is, one of these two lines ends the function. The loop never sees a second table.",
             ["            return True", "            return False"]),
    test=("Swap the tables. The order must not matter.",
          ["has_table([(6, True), (2, True)], 4)", "has_table([(2, True), (6, True)], 4)"]),
    fix=[("        else:\n            return False\n", "")],
    why="One table that is too small says nothing about the others. “No” is only certain after the last one, "
        "and that `return False` is already there.",
)

problems = [
    dict(
        title="The smallest box", level="easy", file="boxes.py",
        story="`pick_box` returns the smallest box that is big enough, or `None`.",
        code=r'''
def pick_box(boxes, size):
    """The smallest box with room for this size, or None."""
    for box in boxes:
        if box >= size:
            return box
    return None
''',
        checks=["pick_box([10, 20, 30], 15) == 20", "pick_box([30, 10, 20], 8) == 10", "pick_box([5], 8) == None"],
        hint="It returns the first box that fits. When do you know that it's also the smallest one?",
        fix=[("    for box in boxes:\n        if box >= size:\n            return box\n    return None\n",
              "    return min((box for box in boxes if box >= size), default=None)\n")],
        why="The first one that fits isn't the best one. For “smallest” or “cheapest” you have to see them all.",
    ),
    dict(
        title="Find a file", level="medium", file="search.py",
        story="A folder is a dict: files have a size, folders are dicts again. `find` returns the path of a file.",
        code=r'''
def find(folder, name):
    """The path of a file, such as "src/main.py", or None."""
    for entry, content in folder.items():
        if entry == name:
            return entry
        if isinstance(content, dict):
            path = find(content, name)
            return f"{entry}/{path}" if path else None
    return None
''',
        checks=['find({"docs": {"plan.txt": 3}, "src": {"main.py": 9}}, "plan.txt") == "docs/plan.txt"',
                'find({"docs": {"plan.txt": 3}, "src": {"main.py": 9}}, "main.py") == "src/main.py"',
                'find({"a.txt": 1}, "b.txt") == None'],
        hint="The first folder doesn't have the file. What does the loop do with the second one?",
        fix=[('            return f"{entry}/{path}" if path else None\n', '            if path:\n                return f"{entry}/{path}"\n')],
        why="Nothing in the first folder isn't an answer yet. Return only when the file was found, and look into the next folder otherwise.",
    ),
]
