name = "Queue or stack"
idea = "The next item comes from the wrong end: the newest one, where the oldest has its turn, or the other way round."
clues = [
    "The order comes out backwards.",
    "There is a way, but not the shortest one.",
    "`append` and `pop()` in code that should be fair.",
]
test = "Put in 1, 2, 3. Which one comes out first?"
tags = ["BFS vs DFS"]
rules = ["stack-trace-processor:inner_first"]

example = dict(
    file="printer.py",
    story="A printer prints the pages in the order in which they arrive.",
    code=r'''
class Printer:
    def __init__(self):
        self.waiting = []

    def send(self, page):
        self.waiting.append(page)

    def print_next(self):
        """The page whose turn it is."""
        return self.waiting.pop()
''',
    checks=['printer = Printer()\nprinter.send("A")\nprinter.print_next() == "A"',
            'printer = Printer()\nprinter.send("A")\nprinter.send("B")\nprinter.print_next() == "A"'],
    look="With one page it's right. With two pages the last one comes out first.",
    suspect=("`append` adds at the end, and `pop()` takes from the end, too.", ["self.waiting.append(page)", "self.waiting.pop()"]),
    test=("Three numbers are enough to see which end it is.", ["[1, 2, 3].pop()", "[1, 2, 3].pop(0)"]),
    fix=[("self.waiting.pop()", "self.waiting.pop(0)")],
    why="First come, first served: in at one end, out at the other. For long lists use `collections.deque` with `popleft()`, because `pop(0)` has to move all the others.",
)

problems = [
    dict(
        title="Undo", level="easy", file="undo.py",
        story="`undo` takes back the last change, and then the one before it.",
        code=r'''
class Text:
    def __init__(self):
        self.text = ""
        self.earlier = []

    def write(self, more):
        self.earlier.append(self.text)
        self.text += more

    def undo(self):
        """Goes back to the text before the last change."""
        if self.earlier:
            self.text = self.earlier.pop(0)
''',
        checks=['note = Text()\nnote.write("Hi")\nnote.undo()\nnote.text == ""',
                'note = Text()\nnote.write("Hi")\nnote.write(" Ana")\nnote.undo()\nnote.text == "Hi"',
                'note = Text()\nnote.undo()\nnote.text == ""'],
        hint="Which of the earlier texts does `undo` need: the oldest or the newest?",
        fix=[("self.earlier.pop(0)", "self.earlier.pop()")],
        why="Undo goes backwards, so the newest text has to come first. That is a stack: in and out at the same end.",
    ),
    dict(
        title="Fewest stops", level="medium", file="stops.py",
        story="`{\"A\": \"BC\"}` is a bus map: from A you can go to B and to C. `fewest_stops` returns how many stops the shortest way has.",
        code=r'''
def fewest_stops(bus_map, start, goal):
    """Stops on the shortest way, or None if there is no way."""
    waiting = [(start, 0)]
    seen = {start}
    while waiting:
        here, stops = waiting.pop()
        if here == goal:
            return stops
        for there in bus_map.get(here, ""):
            if there not in seen:
                seen.add(there)
                waiting.append((there, stops + 1))
    return None
''',
        checks=['fewest_stops({"A": "B", "B": "C"}, "A", "C") == 2',
                'fewest_stops({"A": "BC", "B": "E", "C": "D", "D": "E"}, "A", "E") == 2',
                'fewest_stops({"A": "B"}, "A", "Z") == None'],
        hint="From A you can go to B and to C. Which of the two does `pop()` take, and where does it go from there?",
        fix=[("waiting.pop()", "waiting.pop(0)")],
        why="With `pop()` the search follows one way to its end. With `pop(0)` it first looks at everything that is one stop away, "
            "then two stops, and so on. So the first time it finds the goal, the way is the shortest.",
    ),
]
