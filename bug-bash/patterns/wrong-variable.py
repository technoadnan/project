name = "Wrong variable"
idea = "The idea is right, but one line uses the wrong name: the old value instead of the new one, or `a` instead of `b`."
clues = [
    "The code reads well, and the result is wrong anyway.",
    "A value is worked out and then never used.",
    "Two lines are almost the same, because one was copied.",
]
test = "Go through the names in each line and say what is in them right now."
tags = ["typo", "copy and paste"]
rules = ["comment-moderation:new_text", "aggregate-transactions:of_the_original", "watchlists:this_list"]

example = dict(
    file="price.py",
    story="First the discount is taken off. Then tax is added to what is left.",
    code=r'''
def final_price(price, discount, tax):
    """Price minus discount, plus tax in percent."""
    reduced = price - discount
    return price + price * tax // 100
''',
    checks=["final_price(100, 0, 10) == 110", "final_price(100, 20, 10) == 88"],
    look="Without a discount it's right. With a discount of 20 the price is still 110.",
    suspect=("`reduced` is worked out in one line, and the next line doesn't use it.",
             ["reduced = price - discount", "return price + price * tax // 100"]),
    test=("Say what is in each name for a price of 100 and a discount of 20.",
          ["price, discount = 100, 20\nreduced = price - discount\n(price, reduced)"]),
    fix=[("return price + price * tax // 100", "return reduced + reduced * tax // 100")],
    why="After the first line, the right number is in `reduced`. A value that nobody uses is a strong sign of this pattern, and many editors show it in grey.",
)

problems = [
    dict(
        title="Steps on a grid", level="easy", file="steps.py",
        story="You can walk left, right, up and down. `steps` counts the steps from one point to another. A point is a pair such as `(3, 4)`.",
        code=r'''
def steps(start, goal):
    """The number of steps between two points."""
    across = abs(goal[0] - start[0])
    down = abs(goal[1] - start[0])
    return across + down
''',
        checks=["steps((0, 0), (3, 4)) == 7", "steps((2, 2), (5, 2)) == 3", "steps((1, 5), (1, 9)) == 4"],
        hint="One of the two lines in the middle is a copy of the other. Compare them, character by character.",
        fix=[("goal[1] - start[0]", "goal[1] - start[1]")],
        why="The line was copied, and only one of its two numbers was changed. The first two checks can't see it, because both numbers of `start` are the same there.",
    ),
    dict(
        title="Best of every class", level="medium", file="classes.py",
        story="`best` finds the student with the most points in each class.",
        code=r'''
def best(classes):
    """The best student of every class."""
    result = {}
    for name, points in classes.items():
        leader = None
        for student in points:
            if leader is None or points[student] > points[leader]:
                leader = student
        result[name] = student
    return result
''',
        checks=['best({"1a": {"Ana": 7, "Ben": 9}}) == {"1a": "Ben"}', 'best({"1a": {"Ana": 9, "Ben": 7}}) == {"1a": "Ana"}',
                'best({"1a": {"Ana": 9, "Ben": 7}, "1b": {"Cem": 5}}) == {"1a": "Ana", "1b": "Cem"}'],
        hint="The inner loop is over. What is in `student` now, and what is in `leader`?",
        fix=[("result[name] = student", "result[name] = leader")],
        why="After a loop, its variable still holds the last item. So the code always returned the last student. "
            "That is right by chance, whenever the last one is also the best.",
    ),
]
