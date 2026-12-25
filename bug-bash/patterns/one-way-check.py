name = "One-way check"
idea = "The code looks at a pair from one side only: from A to B, but never from B to A."
clues = [
    "It works in one order and fails in the other.",
    "Ana can't see Ben, but Ben can see Ana.",
    "Something new is noticed, something that has disappeared isn't.",
]
test = "Swap the two sides. Should the answer stay the same?"
tags = ["one-way check"]
rules = ["loan-lifecycle:both_roles", "currency-conversion:one_way", "actor-follows:same_name_unfollow"]

example = dict(
    file="roads.py",
    story="Every road is a pair of towns, and it can be used in both directions.",
    code=r'''
def connected(roads, a, b):
    """True if a road joins the two towns."""
    return (a, b) in roads
''',
    checks=['connected([("Rome", "Pisa")], "Rome", "Pisa") == True', 'connected([("Rome", "Pisa")], "Pisa", "Rome") == True',
            'connected([("Rome", "Pisa")], "Rome", "Bari") == False'],
    look="There is a road from Rome to Pisa, but not from Pisa to Rome. It's the same road.",
    suspect=("Each road is in the list once, in one order. The code asks for exactly that order.", "(a, b) in roads"),
    test=("Ask for the pair in both orders.", ['("Rome", "Pisa") in [("Rome", "Pisa")]', '("Pisa", "Rome") in [("Rome", "Pisa")]']),
    fix=[("return (a, b) in roads", "return (a, b) in roads or (b, a) in roads")],
    why="If something goes both ways, the code has to ask both ways. Or it stores both directions from the start.",
)

problems = [
    dict(
        title="Can they chat?", level="easy", file="chat.py",
        story="`blocked` holds the people that somebody has blocked. Two people can chat as long as neither of them has blocked the other.",
        code=r'''
def can_chat(blocked, a, b):
    """False if one of the two has blocked the other."""
    return b not in blocked.get(a, [])
''',
        checks=['can_chat({"ana": ["ben"]}, "ana", "ben") == False', 'can_chat({"ana": ["ben"]}, "ben", "ana") == False',
                'can_chat({"ana": ["ben"]}, "ana", "cem") == True'],
        hint="Whose list does the code look at? There are two people in a chat.",
        fix=[("return b not in blocked.get(a, [])", "return b not in blocked.get(a, []) and a not in blocked.get(b, [])")],
        why="Only the list of the first person was checked. The same question has to be asked for the second one.",
    ),
    dict(
        title="What has changed?", level="medium", file="changes.py",
        story="`changed` compares two versions of the settings. It returns the names of all settings that are different, new or gone.",
        code=r'''
def changed(old, new):
    """The names of all settings that aren't the same, sorted."""
    names = []
    for name in new:
        if old.get(name) != new.get(name):
            names.append(name)
    return sorted(names)
''',
        checks=['changed({"size": 1}, {"size": 2}) == ["size"]', 'changed({"size": 1}, {"size": 1, "font": "Arial"}) == ["font"]',
                'changed({"size": 1, "font": "Arial"}, {"size": 1}) == ["font"]'],
        hint="Which names does the loop visit? Is there one that it can never see?",
        fix=[("for name in new:", "for name in old.keys() | new.keys():")],
        why="The loop only walked through `new`, so it never saw what was gone. `old.keys() | new.keys()` is every name that is in at least one of the two.",
    ),
]
