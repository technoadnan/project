name = "Shared by accident"
idea = "Two names belong to the same list or dict, so a change through one of them shows up in the other."
clues = [
    "Data changes, although nobody seems to have touched it.",
    "The first result changes when the second one is made.",
    "`b = a`, `[[0] * 3] * 3`, or a method that returns its own list.",
]
test = "Change what you got back, then ask again."
tags = ["aliasing", "copy", "reference"]
rules = ["comments-replies:snapshot", "loan-lifecycle:snapshots", "image-pipeline:own_copy", "return-risk:detached"]

example = dict(
    file="basket.py",
    story="`items` shows what is in the basket. Only `add` can put something into it.",
    code=r'''
class Basket:
    def __init__(self):
        self._items = []

    def add(self, item):
        self._items.append(item)

    def items(self):
        """What is in the basket."""
        return self._items
''',
    checks=['basket = Basket()\nbasket.add("milk")\nbasket.items() == ["milk"]',
            'basket = Basket()\nbasket.add("milk")\nbasket.items().append("gold")\nbasket.items() == ["milk"]'],
    look="There is gold in the basket, although nobody called `add` for it.",
    suspect=("`items` hands out the basket's own list. Whoever gets it can change it.", "return self._items"),
    test=("Ask Python if both are the same list.", ["basket = Basket()\nbasket.items() is basket._items"]),
    fix=[("return self._items", "return list(self._items)")],
    why="Returning a list doesn't copy it. `list(...)` makes a copy, and nobody can reach the basket through a copy.",
)

problems = [
    dict(
        title="An empty board", level="easy", file="board.py",
        story="`new_board` returns a board full of zeros, as a list of rows.",
        code=r'''
def new_board(rows, cols):
    """A board full of zeros."""
    return [[0] * cols] * rows
''',
        checks=["new_board(2, 3) == [[0, 0, 0], [0, 0, 0]]",
                "board = new_board(2, 3)\nboard[0][0] = 5\nboard == [[5, 0, 0], [0, 0, 0]]"],
        hint="`[row] * 2`: are these two rows, or the same row twice?",
        fix=[("[[0] * cols] * rows", "[[0] * cols for _ in range(rows)]")],
        why="`* rows` repeats a reference to one single row. The comprehension runs `[0] * cols` again for every row.",
    ),
    dict(
        title="Default settings", level="medium", file="settings.py",
        story="Everybody starts with the default settings, plus their own changes and a tab with their name.",
        code=r'''
DEFAULTS = {"theme": "dark", "tabs": ["home"]}


def settings_for(user, changes):
    """The defaults with the user's changes, plus a tab for the user."""
    settings = dict(DEFAULTS)
    settings.update(changes)
    settings["tabs"].append(user)
    return settings
''',
        checks=['settings_for("ana", {})["tabs"] == ["home", "ana"]',
                'settings_for("ana", {})\nsettings_for("ben", {})["tabs"] == ["home", "ben"]',
                'mine = {"tabs": ["news"]}\nsettings_for("ana", mine)\nmine == {"tabs": ["news"]}'],
        hint="`dict(DEFAULTS)` makes a new dict. Does it also make a new list for `\"tabs\"`?",
        fix=[('settings["tabs"].append(user)', 'settings["tabs"] = settings["tabs"] + [user]')],
        why="`dict(...)` copies only the outer level. The list inside still belonged to `DEFAULTS`, or to the caller. "
            "`+` builds a new list and leaves the old one alone.",
    ),
]
