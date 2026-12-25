name = "Shared default value"
idea = "A default such as `[]` is made only once, when Python reads the function. All calls share it."
clues = [
    "The first call is right, and the second one remembers something.",
    "`def f(x, items=[])`, or a list directly below `class`.",
    "Two objects seem to have the same data.",
]
test = "Call it twice without that argument."
tags = ["mutable default"]
rules = ["loan-lifecycle:own_state"]

example = dict(
    file="tags.py",
    story="`add_tag` adds a tag to a list. Without a list, it starts a new one.",
    code=r'''
def add_tag(tag, tags=[]):
    """The list with the new tag."""
    tags.append(tag)
    return tags
''',
    checks=['add_tag("new") == ["new"]', 'add_tag("new")\nadd_tag("sale") == ["sale"]', 'add_tag("sale", ["new"]) == ["new", "sale"]'],
    look="The first call is right. In the second one, the tag from the first call is still there.",
    suspect=("This `[]` isn't made for every call. It's made once, together with the function.", "tags=[]"),
    test=("A function keeps its default values. Look at them after a call.", ['add_tag("new")\nadd_tag.__defaults__']),
    fix=[("tags=[]", "tags=None"), ("    tags.append(tag)\n", "    if tags is None:\n        tags = []\n    tags.append(tag)\n")],
    why="`None` means “nothing was passed”. The new list is made inside the function, so every call gets its own.",
)

problems = [
    dict(
        title="Two teams", level="easy", file="team.py",
        story="Everybody who joins a team is on its list of members.",
        code=r'''
class Team:
    members = []

    def __init__(self, name):
        self.name = name

    def join(self, person):
        self.members.append(person)
''',
        checks=['red = Team("red")\nred.join("Ana")\nred.members == ["Ana"]',
                'red, blue = Team("red"), Team("blue")\nred.join("Ana")\nblue.members == []'],
        hint="How many lists does this code make for two teams?",
        fix=[("    members = []\n\n", ""), ("        self.name = name\n", "        self.name = name\n        self.members = []\n")],
        why="A list directly below `class` belongs to the class, so all teams share it. In `__init__`, each team gets a list of its own.",
    ),
    dict(
        title="Ticket numbers", level="medium", file="tickets.py",
        story="A ticket gets the next free number, unless a number is passed.",
        code=r'''
from itertools import count

numbers = count(1)    # next(numbers) gives 1, then 2, then 3


def ticket(text, number=next(numbers)):
    """A ticket with a number of its own."""
    return {"number": number, "text": text}
''',
        checks=['ticket("Login")["number"] == 1', 'ticket("Login")\nticket("Logout")["number"] == 2', 'ticket("Login", 7)["number"] == 7'],
        hint="When does Python run `next(numbers)`, and how often?",
        fix=[("number=next(numbers)", "number=None"),
             ('    return {"number"', '    if number is None:\n        number = next(numbers)\n    return {"number"')],
        why="This isn't only about lists: every default value is worked out once. The same happens with `time=now()`, where the clock seems to stand still.",
    ),
]
