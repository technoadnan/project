name = "Zero or nothing"
idea = "`if value:` is false for `None`, but also for `0`, for `\"\"` and for an empty list."
clues = [
    "0 is treated as if nobody had entered anything.",
    "`value or default`, `if value:` or `if not value:`.",
    "You can't clear a text, or set a price to 0.",
]
test = "Pass 0, then \"\", then `None`."
tags = ["falsy", "truthy"]
rules = ["aggregate-transactions:zero_stays", "shopping-cart:zero_removes", "url-shortener:ttl_positive", "sales-reporting:empty_filter"]

example = dict(
    file="volume.py",
    story="A player remembers the volume. If nothing was saved yet, it starts at 50.",
    code=r'''
def volume(saved):
    """The saved volume, or 50 if nothing was saved."""
    return saved or 50
''',
    checks=["volume(80) == 80", "volume(None) == 50", "volume(0) == 0"],
    look="80 stays 80, and without a saved value you get 50. But 0 means silent, and it turns into 50.",
    suspect=("`or` takes the right side as soon as the left side counts as false.", "saved or 50"),
    test=("Ask Python what counts as false.", ["bool(None)", "bool(0)"]),
    fix=[("return saved or 50", "return 50 if saved is None else saved")],
    why="“Nothing was saved” is `None`, and `is None` asks for exactly that. 0 is a value like any other.",
)

problems = [
    dict(
        title="The cheapest offer", level="easy", file="offers.py",
        story="`cheapest` finds the lowest price. Some offers are free.",
        code=r'''
def cheapest(prices):
    """The lowest price, or None if there are no prices."""
    lowest = None
    for price in prices:
        if not lowest or price < lowest:
            lowest = price
    return lowest
''',
        checks=["cheapest([3, 2, 5]) == 2", "cheapest([]) == None", "cheapest([0, 4]) == 0"],
        hint="The first price is 0. What does `not lowest` say in the second round?",
        fix=[("if not lowest or", "if lowest is None or")],
        why="`not lowest` was meant to ask “is this the first price?”. But it's also true for 0, so the free offer was thrown away.",
    ),
    dict(
        title="Edit a task", level="medium", file="tasks.py",
        story="`edit` returns the task with its changes. Whatever isn't passed stays as it is. A note can be cleared with `\"\"`, and 0 minutes are fine.",
        code=r'''
def edit(task, note=None, minutes=None):
    """The task with the new note and the new minutes, if given."""
    return {
        "note": note or task["note"],
        "minutes": minutes or task["minutes"],
    }
''',
        checks=['edit({"note": "call", "minutes": 5}, minutes=10) == {"note": "call", "minutes": 10}',
                'edit({"note": "call", "minutes": 5}, note="") == {"note": "", "minutes": 5}',
                'edit({"note": "call", "minutes": 5}, minutes=0) == {"note": "call", "minutes": 0}'],
        hint="How can the function tell “clear the note” from “leave the note alone”? Look at the default values.",
        fix=[('note or task["note"]', 'task["note"] if note is None else note'),
             ('minutes or task["minutes"]', 'task["minutes"] if minutes is None else minutes')],
        why="Only `None` means “not passed”. An empty text and a 0 are new values, and `or` had thrown them away.",
    ),
]
