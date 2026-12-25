name = "Late binding"
idea = "A function that is made in a loop doesn't remember the value. It looks it up when it's called, and by then the loop is over."
clues = [
    "All buttons do the same: what the last one should do.",
    "A `lambda` or a `def` inside a loop.",
    "It works with one item, but not with several.",
]
test = "Make two functions in a loop, and call the first one."
tags = ["closure", "lambda"]
rules = ["event-recommendation:every_category"]

example = dict(
    file="buttons.py",
    story="`make_buttons` returns a function for every button. It says which button was pressed.",
    code=r'''
def make_buttons(names):
    """One function for every name."""
    buttons = []
    for name in names:
        buttons.append(lambda: f"pressed {name}")
    return buttons
''',
    checks=['make_buttons(["Save"])[0]() == "pressed Save"', 'make_buttons(["Save", "Close"])[0]() == "pressed Save"'],
    look="One button works. With two buttons, the first one says that “Close” was pressed.",
    suspect=("The `lambda` doesn't keep the name. It only knows where to look for it.", 'lambda: f"pressed {name}"'),
    test=("Change a variable after the function was made.", ['name = "Save"\nsay = lambda: name\nname = "Close"\nsay()']),
    fix=[('lambda: f"pressed {name}"', 'lambda name=name: f"pressed {name}"')],
    why="A default value is worked out when the function is made. So every button keeps its own name. `functools.partial` does the same.",
)

problems = [
    dict(
        title="Reminders", level="easy", file="reminders.py",
        story="`reminders` returns a function for every task. Later, somebody calls it to get the text.",
        code=r'''
def reminders(tasks):
    """One function for every task."""
    result = {}
    for task, minutes in tasks.items():
        def text():
            return f"{task} in {minutes} minutes"
        result[task] = text
    return result
''',
        checks=['reminders({"tea": 3})["tea"]() == "tea in 3 minutes"',
                'reminders({"tea": 3, "cake": 40})["tea"]() == "tea in 3 minutes"',
                'reminders({"tea": 3, "cake": 40})["cake"]() == "cake in 40 minutes"'],
        hint="When does `text` look up `task` and `minutes`: when it's made, or when it's called?",
        fix=[("def text():", "def text(task=task, minutes=minutes):")],
        why="When `text` was called, both variables already had the values of the last round. The default values keep the ones from its own round.",
    ),
    dict(
        title="Two filters", level="medium", file="filters.py",
        story="`only` keeps the items that fit all the wishes, for example red and size M.",
        code=r'''
def only(items, wishes):
    """The items that fit all the wishes."""
    for field, value in wishes.items():
        items = (i for i in items if i[field] == value)
    return list(items)
''',
        checks=['red, blue = {"colour": "red", "size": "M"}, {"colour": "blue", "size": "M"}\nonly([red, blue], {"colour": "red"}) == [red]',
                'red, blue = {"colour": "red", "size": "M"}, {"colour": "blue", "size": "M"}\nonly([red, blue], {"colour": "red", "size": "M"}) == [red]'],
        hint="Round brackets make a generator, and a generator does nothing until somebody reads it. Who reads it here, and when?",
        fix=[("(i for i in items if i[field] == value)", "[i for i in items if i[field] == value]")],
        why="Both filters only started to work inside `list(items)`, after the loop. By then `field` was “size” for both of them, and nobody asked for the colour. "
            "Square brackets make a list, and that does the work right away.",
    ),
]
