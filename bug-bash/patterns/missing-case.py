name = "Missing case"
idea = "A value arrives that no branch was written for. Either nothing happens, or the wrong branch takes it."
clues = [
    "A function returns `None`, although the code never says so.",
    "One kind of input is ignored, or treated like another one.",
    "There is an `if` and an `elif`, but no `else`.",
]
test = "List every value that can arrive, and point to the branch for each of them."
tags = ["missing case", "missed state check"]
rules = ["loan-lifecycle:pending_only", "issue-service:moves", "comment-moderation:blocked_edit", "return-risk:missing"]

example = dict(
    file="light.py",
    story="A traffic light: red turns green, green turns yellow, and yellow turns red.",
    code=r'''
def next_light(light):
    """The light that comes after this one."""
    if light == "red":
        return "green"
    if light == "green":
        return "yellow"
''',
    checks=['next_light("red") == "green"', 'next_light("green") == "yellow"', 'next_light("yellow") == "red"'],
    look="Red and green are right. For yellow you get `None`, and that word isn't anywhere in the code.",
    suspect=("A function that runs out of lines returns `None`. So there was no branch for yellow.",
             ['if light == "red"', 'if light == "green"']),
    test=("Write down all the values and look for the branch of each: red has one, green has one, yellow has none.",
          ['[next_light(light) for light in ["red", "green", "yellow"]]']),
    fix=[('        return "yellow"\n',
          '        return "yellow"\n    if light == "yellow":\n        return "red"\n    raise ValueError(f"unknown light: {light}")\n')],
    why="Now every value has a branch. The `raise` at the end is a safety net: the next forgotten value will be an error, and not a silent `None`.",
)

problems = [
    dict(
        title="Higher or lower", level="easy", file="guess.py",
        story="A guessing game answers every guess with “higher”, “lower” or “correct”.",
        code=r'''
def answer(secret, guess):
    """What the game says about a guess."""
    if guess < secret:
        return "higher"
    else:
        return "lower"
''',
        checks=['answer(7, 3) == "higher"', 'answer(7, 9) == "lower"', 'answer(7, 7) == "correct"'],
        hint="Two numbers can be compared in three ways. Which of them ends up in the `else`?",
        fix=[('    else:\n        return "lower"\n', '    if guess > secret:\n        return "lower"\n    return "correct"\n')],
        why="An `else` takes everything that is left, also the case that nobody thought of. Here it was “equal”.",
    ),
    dict(
        title="Cancel an order", level="medium", file="order.py",
        story="An order is open, then paid, then shipped. It can be cancelled until it's shipped. After that, `cancel` raises `ValueError`.",
        code=r'''
class Order:
    def __init__(self):
        self.status = "open"

    def move(self, before, after):
        if self.status != before:
            raise ValueError(f"the order is {self.status}")
        self.status = after

    def pay(self):
        self.move("open", "paid")

    def ship(self):
        self.move("paid", "shipped")

    def cancel(self):
        if self.status == "cancelled":
            raise ValueError("the order is cancelled")
        self.status = "cancelled"
''',
        checks=['order = Order()\norder.cancel()\norder.status == "cancelled"',
                'order = Order()\norder.pay()\norder.cancel()\norder.status == "cancelled"',
                'order = Order()\norder.pay()\norder.ship()\norder.cancel() raises ValueError'],
        hint="Make a list of all four states. What does `cancel` do in each of them, and what should it do?",
        fix=[('        if self.status == "cancelled":\n            raise ValueError("the order is cancelled")\n',
              '        if self.status not in ("open", "paid"):\n            raise ValueError(f"the order is {self.status}")\n')],
        why="The check named one state that isn't allowed, and forgot the other one. It's safer to name those that are allowed: "
            "then every new state is forbidden until somebody has thought about it.",
    ),
]
