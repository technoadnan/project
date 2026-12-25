name = "Overwrite or add"
idea = "The code keeps only the latest value, where it should add it to what is there already."
clues = [
    "The total is just the last entry.",
    "One entry per name is right, two are wrong.",
    "Something from earlier has disappeared.",
]
test = "Send the same key twice."
tags = ["overwrite vs accumulate"]
rules = ["shopping-cart:grows", "shipping-cost:merged", "loan-lifecycle:sum_decides", "aggregate-transactions:three_things"]

example = dict(
    file="hours.py",
    story="A time sheet has pairs of name and hours. `hours_per_person` adds them up for everybody.",
    code=r'''
def hours_per_person(entries):
    """All hours of each person."""
    hours = {}
    for name, worked in entries:
        hours[name] = worked
    return hours
''',
    checks=['hours_per_person([("Ana", 3), ("Ben", 2)]) == {"Ana": 3, "Ben": 2}',
            'hours_per_person([("Ana", 3), ("Ben", 2), ("Ana", 4)]) == {"Ana": 7, "Ben": 2}'],
    look="Ana worked 3 and 4 hours, and the result says 4. That is only her last entry.",
    suspect=("`=` puts the new number in the place of the old one.", "hours[name] = worked"),
    test=("Give the same name once, then twice. The 3 is gone.",
          ['hours_per_person([("Ana", 3)])', 'hours_per_person([("Ana", 3), ("Ana", 4)])']),
    fix=[("hours[name] = worked", "hours[name] = hours.get(name, 0) + worked")],
    why="`hours.get(name, 0)` is what has been counted so far, and 0 the first time.",
)

problems = [
    dict(
        title="Address book", level="easy", file="book.py",
        story="`pages` sorts names into an address book, by their first letter.",
        code=r'''
def pages(names):
    """The names for every first letter, in the given order."""
    book = {}
    for name in names:
        book[name[0]] = [name]
    return book
''',
        checks=['pages(["Ana", "Ben"]) == {"A": ["Ana"], "B": ["Ben"]}',
                'pages(["Ana", "Ben", "Amir"]) == {"A": ["Ana", "Amir"], "B": ["Ben"]}'],
        hint="What happens to the list for “A” when the second name with an A arrives?",
        fix=[("book[name[0]] = [name]", "book.setdefault(name[0], []).append(name)")],
        why="A new list replaced the old one every time. `setdefault` creates the list only once, and `append` adds to it.",
    ),
    dict(
        title="A delivery arrives", level="medium", file="stock.py",
        story="`receive` returns the stock after a delivery. Both are dicts from item to pieces, and neither of them changes.",
        code=r'''
def receive(stock, delivery):
    """The stock after a delivery, as a new dict."""
    return {**stock, **delivery}
''',
        checks=['receive({"tea": 5}, {"milk": 2}) == {"tea": 5, "milk": 2}',
                'receive({"tea": 5, "milk": 2}, {"tea": 10}) == {"tea": 15, "milk": 2}',
                'stock = {"tea": 5}\nreceive(stock, {"tea": 1})\nstock == {"tea": 5}'],
        hint="When a key is in both dicts, which of the two values does `{**a, **b}` keep?",
        fix=[("    return {**stock, **delivery}\n",
              "    after = dict(stock)\n    for item, pieces in delivery.items():\n        after[item] = after.get(item, 0) + pieces\n    return after\n")],
        why="`{**a, **b}` takes the value of `b` for every key they share. Pieces have to be added up, one item at a time.",
    ),
]
