name = "Boundary"
idea = "The code is right below the limit and above it, but wrong exactly on it."
clues = [
    "Only one value goes wrong: the limit itself.",
    "The text says “from”, “up to”, “at least”, “until” or “before”.",
    "Something is allowed once too often, or once too little.",
]
test = "Try the limit itself, one below it and one above it."
tags = ["boundary", "inclusive boundary"]
rules = ["rate-limiter:expire_at_edge", "return-risk:value_edges", "password-reset:exact_edge", "event-recommendation:really_under"]

example = dict(
    file="shipping.py",
    story="Shipping is free from 50 euros. Below that it costs 5.",
    code=r'''
def shipping(total):
    """Free from 50 euros, otherwise 5."""
    if total > 50:
        return 0
    return 5
''',
    checks=["shipping(49) == 5", "shipping(50) == 0", "shipping(51) == 0"],
    look="49 and 51 are right. Only 50, the limit itself, costs 5 and should be free.",
    suspect=("When only the limit is wrong, it's almost always the comparison.", "if total > 50"),
    test=("“From 50” includes 50. Does the comparison include it, too?", ["50 > 50", "50 >= 50"]),
    fix=[("total > 50", "total >= 50")],
    why="“From”, “at least” and “up to” include the limit. “More than”, “under” and “before” don't.",
)

problems = [
    dict(
        title="Three wrong passwords", level="easy", file="login.py",
        story="An account is locked after 3 wrong passwords. From then on even the right one doesn't help.",
        code=r'''
class Login:
    def __init__(self, password):
        self.password = password
        self.wrong = 0

    def enter(self, text):
        """Returns "welcome", "wrong", or "locked" after 3 wrong passwords."""
        if self.wrong > 3:
            return "locked"
        if text == self.password:
            return "welcome"
        self.wrong += 1
        return "wrong"
''',
        checks=[
            'login = Login("sesame")\nlogin.enter("sesame") == "welcome"',
            'login = Login("sesame")\nfor guess in ["a", "b"]: login.enter(guess)\nlogin.enter("sesame") == "welcome"',
            'login = Login("sesame")\nfor guess in ["a", "b", "c"]: login.enter(guess)\nlogin.enter("sesame") == "locked"',
        ],
        hint="How high is `self.wrong` after three wrong passwords? Put that number into the `if`.",
        fix=[("self.wrong > 3", "self.wrong >= 3")],
        why="After three mistakes `self.wrong` is 3, and `3 > 3` is false. So the account stayed open for one more try.",
    ),
    dict(
        title="Is the room free?", level="medium", file="rooms.py",
        story="A booking `(9, 11)` keeps a room from 9 until 11. The next one can start at 11 sharp.",
        code=r'''
def is_free(bookings, start, end):
    """True if nobody has the room between start and end."""
    for begins, ends in bookings:
        if start <= ends and end >= begins:
            return False
    return True
''',
        checks=["is_free([(9, 11)], 11, 12) == True", "is_free([(9, 11)], 8, 9) == True",
                "is_free([(9, 11)], 10, 12) == False", "is_free([(9, 11)], 9, 11) == False"],
        hint="One booking ends at 11, the next one starts at 11. Is `start <= ends` true? Should it be?",
        fix=[("start <= ends and end >= begins", "start < ends and end > begins")],
        why="The end doesn't belong to a booking any more. Two bookings overlap only if each of them starts before the other one ends.",
    ),
]
