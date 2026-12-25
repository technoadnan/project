name = "Left over from last time"
idea = "Something from the last round is still there: a counter, a remembered result, or a field that a reset forgot."
clues = [
    "The first run is right, the second one is wrong.",
    "After undo or restart, one thing still has its old value.",
    "The data has changed, but the result hasn't.",
]
test = "Use it, change something, and use it again."
tags = ["undo state"]
rules = ["payment-validation:everything_new", "keyword-blocking:clean_slate", "payments-api:fresh_balance", "stack-trace-processor:in_a_row"]

example = dict(
    file="playlist.py",
    story="`length` adds up all songs once and remembers the result, because long lists take time.",
    code=r'''
class Playlist:
    def __init__(self):
        self.songs = []
        self._length = None

    def add(self, seconds):
        self.songs.append(seconds)

    def length(self):
        """The seconds of all songs together."""
        if self._length is None:
            self._length = sum(self.songs)
        return self._length
''',
    checks=["mix = Playlist()\nmix.add(200)\nmix.add(100)\nmix.length() == 300",
            "mix = Playlist()\nmix.add(200)\nmix.length()\nmix.add(100)\nmix.length() == 300"],
    look="There are two songs, and `length` still gives the 200 seconds of the first one.",
    suspect=("Adding up works, as the first check shows. The remembered result is used again, although a song was added.",
             ["self.songs.append(seconds)", "if self._length is None"]),
    test=("Look at what is remembered after the second song. It's the old number.",
          ["mix = Playlist()\nmix.add(200)\nmix.length()\nmix.add(100)\nmix._length"]),
    fix=[("        self.songs.append(seconds)\n", "        self.songs.append(seconds)\n        self._length = None\n")],
    why="Whoever changes the data also has to forget what was worked out from it.",
)

problems = [
    dict(
        title="Play again", level="easy", file="game.py",
        story="After three hits the game is over, and points don't count any more. `restart` begins a new game.",
        code=r'''
class Game:
    def __init__(self):
        self.score = 0
        self.lives = 3
        self.over = False

    def hit(self):
        self.lives -= 1
        if self.lives == 0:
            self.over = True

    def collect(self, points):
        if not self.over:
            self.score += points

    def restart(self):
        """Everything is like in a new game."""
        self.score = 0
        self.lives = 3
''',
        checks=["game = Game()\ngame.collect(10)\ngame.restart()\ngame.score == 0",
                "game = Game()\nfor _ in range(3): game.hit()\ngame.restart()\ngame.collect(10)\ngame.score == 10"],
        hint="Compare `restart` with `__init__`, line by line.",
        fix=[('Everything is like in a new game."""\n        self.score = 0\n        self.lives = 3\n',
              'Everything is like in a new game."""\n        self.score = 0\n        self.lives = 3\n        self.over = False\n')],
        why="`__init__` sets three fields and `restart` only two. The new game was over before it began.",
    ),
    dict(
        title="Practice streaks", level="medium", file="streaks.py",
        story="Each week is a list of days, 1 with practice and 0 without. `best_streaks` returns the longest streak of every week.",
        code=r'''
def best_streaks(weeks):
    """For every week, the most days with practice in a row."""
    result = []
    best = run = 0
    for week in weeks:
        for day in week:
            run = run + 1 if day else 0
            best = max(best, run)
        result.append(best)
    return result
''',
        checks=["best_streaks([[1, 1, 0]]) == [2]", "best_streaks([[1, 1, 1], [0, 1, 0]]) == [3, 1]",
                "best_streaks([[0, 1], [1, 0]]) == [1, 1]"],
        hint="What are `best` and `run` when the second week begins?",
        fix=[("    best = run = 0\n    for week in weeks:\n", "    for week in weeks:\n        best = run = 0\n")],
        why="Both counters belong to one week. Set before the loop, they carried the first week over into the second.",
    ),
]
