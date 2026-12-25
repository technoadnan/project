name = "Counted twice"
idea = "The same thing is matched or counted more than once, because nothing marks it as used."
clues = [
    "It's wrong only when something appears twice.",
    "One item stands in for two.",
    "`in` says that something is there, but not how many are left.",
]
test = "Repeat one item in the input."
tags = ["counting"]
rules = ["payment-reconciliation:once", "file-dedup:same_file_once", "actor-follows:one_message", "event-recommendation:once"]

example = dict(
    file="tiles.py",
    story="Can you lay this word with your letter tiles? Every tile can be used once.",
    code=r'''
def can_lay(word, tiles):
    """True if there is a tile for every letter of the word."""
    for letter in word:
        if letter not in tiles:
            return False
    return True
''',
    checks=['can_lay("box", "xob") == True', 'can_lay("tea", "tee") == False', 'can_lay("book", "bok") == False'],
    look="“book” needs two tiles with an o. There is only one, and the answer is still `True`.",
    suspect=("`in` finds the same o twice. Nothing takes a used tile away.", "if letter not in tiles"),
    test=("Count the letter on both sides.", ['"book".count("o")', '"bok".count("o")']),
    fix=[("    for letter in word:\n        if letter not in tiles:\n            return False\n",
          "    left = list(tiles)\n    for letter in word:\n        if letter not in left:\n            return False\n        left.remove(letter)\n")],
    why="What was used is gone. The code works on its own list of tiles, so the caller's tiles don't change.",
)

problems = [
    dict(
        title="Pairs of socks", level="easy", file="socks.py",
        story="`pairs` counts how many pairs of the same colour are in a drawer. Every sock belongs to one pair at most.",
        code=r'''
def pairs(socks):
    """How many pairs can be made."""
    count = 0
    for i, sock in enumerate(socks):
        if sock in socks[i + 1:]:
            count += 1
    return count
''',
        checks=['pairs(["red", "blue", "red"]) == 1', 'pairs(["red", "red", "red"]) == 1', 'pairs(["red", "red", "red", "red"]) == 2'],
        hint="With three red socks, how often does the loop find a partner? Which sock is used twice?",
        fix=[("    count = 0\n    for i, sock in enumerate(socks):\n        if sock in socks[i + 1:]:\n            count += 1\n    return count\n",
              "    waiting = set()\n    count = 0\n    for sock in socks:\n        if sock in waiting:\n            waiting.remove(sock)\n"
              "            count += 1\n        else:\n            waiting.add(sock)\n    return count\n")],
        why="A sock waits until its partner comes, and then both are gone. "
            "Counting works, too: `sum(n // 2 for n in Counter(socks).values())`.",
    ),
    dict(
        title="Who has paid?", level="medium", file="orders.py",
        story="Every payment belongs to an open order with the same amount. `match` returns the order id for each payment, or `None`.",
        code=r'''
def match(orders, payments):
    """The id of an order for every payment. Orders are (id, amount)."""
    result = []
    for paid in payments:
        found = None
        for order in orders:
            if order[1] == paid:
                found = order[0]
                break
        result.append(found)
    return result
''',
        checks=['match([("a", 5), ("b", 7)], [7, 5]) == ["b", "a"]', 'match([("a", 5), ("b", 5)], [5, 5]) == ["a", "b"]',
                'match([("a", 5)], [5, 5]) == ["a", None]', 'orders = [("a", 5)]\nmatch(orders, [5])\norders == [("a", 5)]'],
        hint="Order a is paid. How would the second payment know that?",
        fix=[("    result = []\n", "    result, still_open = [], list(orders)\n"),
             ("        for order in orders:\n", "        for order in still_open:\n"),
             ("                found = order[0]\n", "                found = order[0]\n                still_open.remove(order)\n")],
        why="A paid order leaves the list, so the next payment finds the next one. "
            "Removing it is safe here, because the loop ends right after.",
    ),
]
