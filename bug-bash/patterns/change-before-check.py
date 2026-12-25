name = "Change before the check"
idea = "The code changes something and then finds out that it shouldn't have. The change stays."
clues = [
    "After a refused or failed call, the numbers are wrong.",
    "Half of a batch was saved.",
    "The check comes after the change, or inside the loop that makes the changes.",
]
test = "Let the last check fail, then look at what has changed already."
tags = ["premature state update"]
rules = ["loan-lifecycle:check_first", "currency-conversion:whole_batch", "banking-ledger:whole_batch", "actor-follows:valid_first"]

example = dict(
    file="bank.py",
    story="`transfer` moves money. If there isn't enough, it returns `False` and changes nothing.",
    code=r'''
def transfer(accounts, source, target, amount):
    """Moves money. False, and no change, if there isn't enough."""
    accounts[target] += amount
    if accounts[source] < amount:
        return False
    accounts[source] -= amount
    return True
''',
    checks=['accounts = {"ana": 10, "ben": 0}\ntransfer(accounts, "ana", "ben", 4)\naccounts == {"ana": 6, "ben": 4}',
            'transfer({"ana": 10, "ben": 0}, "ana", "ben", 50) == False',
            'accounts = {"ana": 10, "ben": 0}\ntransfer(accounts, "ana", "ben", 50)\naccounts == {"ana": 10, "ben": 0}'],
    look="The transfer was refused. Ana still has her 10, but Ben has 50 now.",
    suspect=("Read the lines from top to bottom. The money arrives before anybody has checked if it's there.",
             ["accounts[target] += amount", "if accounts[source] < amount"]),
    test=("Ask for too much and look at both accounts.",
          ['accounts = {"ana": 10, "ben": 0}\ntransfer(accounts, "ana", "ben", 50)\naccounts']),
    fix=[("    accounts[target] += amount\n", ""),
         ("    accounts[source] -= amount\n", "    accounts[source] -= amount\n    accounts[target] += amount\n")],
    why="First all the checks, then all the changes. A call that says no leaves everything as it was.",
)

problems = [
    dict(
        title="Guest list", level="easy", file="guests.py",
        story="`invite` adds a group to the guest list: everybody, or nobody if the list would get longer than `limit`.",
        code=r'''
def invite(guests, group, limit):
    """Adds the whole group. False, and no change, if there isn't room."""
    for name in group:
        if len(guests) == limit:
            return False
        guests.append(name)
    return True
''',
        checks=['guests = ["Ana"]\ninvite(guests, ["Ben"], 2)\nguests == ["Ana", "Ben"]',
                'invite(["Ana"], ["Ben", "Cem"], 2) == False',
                'guests = ["Ana"]\ninvite(guests, ["Ben", "Cem"], 2)\nguests == ["Ana"]'],
        hint="Who is on the list already when the loop notices that it's full?",
        fix=[("    for name in group:\n        if len(guests) == limit:\n            return False\n        guests.append(name)\n",
              "    if len(guests) + len(group) > limit:\n        return False\n    guests.extend(group)\n")],
        why="The question is about the whole group, so it has one answer before the first name goes on the list.",
    ),
    dict(
        title="New prices", level="medium", file="prices.py",
        story="`import_prices` takes over prices from lines such as `tea=4`: all of them, or none if a line is wrong.",
        code=r'''
def import_prices(prices, lines):
    """Takes over all the new prices, or none if a line is wrong."""
    for line in lines:
        item, _, price = line.partition("=")
        if not price.isdigit():
            return f"wrong line: {line}"
        prices[item] = int(price)
    return "ok"
''',
        checks=['prices = {"tea": 3}\nimport_prices(prices, ["tea=4", "milk=2"])\nprices == {"tea": 4, "milk": 2}',
                'import_prices({}, ["tea=4", "milk=?"]) == "wrong line: milk=?"',
                'prices = {"tea": 3}\nimport_prices(prices, ["tea=4", "milk=?"])\nprices == {"tea": 3}'],
        hint="You only know that all lines are right after the last one. Where can the new prices wait until then?",
        fix=[("    for line in lines:\n", "    new = {}\n    for line in lines:\n"),
             ("        prices[item] = int(price)\n    return \"ok\"\n", "        new[item] = int(price)\n    prices.update(new)\n    return \"ok\"\n")],
        why="The new prices are collected on the side. Only when every line was right, one single step takes them over.",
    ),
]
