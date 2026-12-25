name = "Been there already"
idea = "Nothing marks where the code has been, so it walks in circles or counts the same place twice."
clues = [
    "It never ends, or you get a `RecursionError`.",
    "It works, until two things point to each other.",
    "The same place is in the result twice.",
]
test = "Give it a circle: A leads to B, and B leads back to A."
tags = ["visited state"]
rules = ["currency-conversion:any_length"]

example = dict(
    file="links.py",
    story="`reachable` collects all pages that you can get to by clicking.",
    code=r'''
def reachable(links, page):
    """Every page you can get to from here, sorted."""
    found = []
    waiting = [page]
    while waiting:
        current = waiting.pop()
        found.append(current)
        waiting += links.get(current, [])
    return sorted(found)
''',
    checks=['reachable({"home": ["news"], "news": ["shop"]}, "home") == ["home", "news", "shop"]',
            'reachable({"home": ["news"], "news": ["home"]}, "home") == ["home", "news"]'],
    look="The first check is right. The second one never ends: home links to news, and news links back to home.",
    suspect=("Every page is put on the list again and again. Nothing says “this one is done”.",
             ["found.append(current)", "waiting += links.get(current, [])"]),
    test=("Follow the links by hand, five times.",
          ['links, page, way = {"home": "news", "news": "home"}, "home", []\nfor _ in range(5):\n    page = links[page]\n    way.append(page)\nway']),
    fix=[("        found.append(current)\n        waiting += links.get(current, [])\n",
          "        if current not in found:\n            found.append(current)\n            waiting += links.get(current, [])\n")],
    why="Each page is handled once. When the code comes back to it, it finds the mark and goes on. If there are many pages, use a `set` for the marks: it's faster.",
)

problems = [
    dict(
        title="What comes before?", level="easy", file="before.py",
        story="`needs` says which tasks have to be finished first. `before` collects everything that has to be done before a task, each thing once.",
        code=r'''
def before(needs, task):
    """All tasks that come before this one, sorted."""
    result = []
    for other in needs.get(task, []):
        result += [other] + before(needs, other)
    return sorted(result)
''',
        checks=['before({"eat": ["cook"], "cook": ["shop"]}, "eat") == ["cook", "shop"]',
                'before({"party": ["cook", "drinks"], "cook": ["shop"], "drinks": ["shop"]}, "party") == ["cook", "drinks", "shop"]'],
        hint="Two ways lead from the party to the shop. What does the code do when it gets there for the second time?",
        fix=[("return sorted(result)", "return sorted(set(result))")],
        why="Cooking and drinks both need the shop, so it was collected twice. A `set` keeps everything once.",
    ),
    dict(
        title="Paint bucket", level="medium", file="paint.py",
        story="A click with the paint bucket gives the pixel a new colour, and all pixels of the same colour that are connected to it.",
        code=r'''
def fill(image, row, col, colour):
    """Paints the pixel and everything connected to it."""
    old = image[row][col]
    waiting = [(row, col)]
    while waiting:
        r, c = waiting.pop()
        inside = 0 <= r < len(image) and 0 <= c < len(image[0])
        if inside and image[r][c] == old:
            image[r][c] = colour
            waiting += [(r - 1, c), (r + 1, c), (r, c - 1), (r, c + 1)]
    return image
''',
        checks=["fill([[1, 1, 0]], 0, 0, 5) == [[5, 5, 0]]", "fill([[1, 0, 1]], 0, 0, 5) == [[5, 0, 1]]",
                "fill([[1, 1, 0]], 0, 0, 1) == [[1, 1, 0]]"],
        hint="How does the code know that a pixel is done? When does that not work?",
        fix=[("    waiting = [(row, col)]\n", "    if old == colour:\n        return image\n    waiting = [(row, col)]\n")],
        why="The new colour is the mark: a painted pixel isn't `old` any more. If both colours are the same, nothing is ever marked. "
            "Then there is nothing to paint either, so the function can stop right away.",
    ),
]
