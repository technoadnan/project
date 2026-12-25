name = "Wrap-around"
idea = "After the last value it starts again: after 23 o'clock comes 0, and after December comes January."
clues = [
    "It's only wrong around midnight, or at the end of a month or a year.",
    "A duration is negative.",
    "There is a month 13, a month 0 or an hour 25.",
]
test = "Start shortly before the end and finish after it."
tags = ["midnight wrap"]
rules = ["event-recommendation:current_weekend"]

example = dict(
    file="sleep.py",
    story="`hours_slept` gets two hours of the day: when somebody went to bed, and when they got up.",
    code=r'''
def hours_slept(to_bed, got_up):
    """Full hours between the two."""
    return got_up - to_bed
''',
    checks=["hours_slept(1, 8) == 7", "hours_slept(23, 7) == 8"],
    look="From 1 to 8 is right. From 23 to 7 gives -16, and nobody sleeps less than nothing.",
    suspect=("This is only right if the second number is the bigger one. After midnight it's smaller.", "got_up - to_bed"),
    test=("A clock goes back to 0 after 23. `% 24` does the same with numbers.", ["7 - 23", "(7 - 23) % 24"]),
    fix=[("return got_up - to_bed", "return (got_up - to_bed) % 24")],
    why="In Python, `% 24` puts every number back on the clock, also a negative one.",
)

problems = [
    dict(
        title="Months later", level="easy", file="months.py",
        story="Months are numbered from 1 to 12.",
        code=r'''
def later(month, count):
    """The month that comes `count` months later."""
    return (month + count) % 12
''',
        checks=["later(3, 2) == 5", "later(11, 3) == 2", "later(10, 2) == 12"],
        hint="Which numbers can `% 12` give? And which numbers do months have?",
        fix=[("(month + count) % 12", "(month - 1 + count) % 12 + 1")],
        why="`% 12` gives 0 to 11, but months go from 1 to 12. So count from 0, wrap around, and add the 1 again.",
    ),
    dict(
        title="Do not disturb", level="medium", file="quiet.py",
        story="A phone is silent from one hour until another one, for example from 22 until 7.",
        code=r'''
def is_silent(hour, start, end):
    """True from `start` until just before `end`."""
    return start <= hour < end
''',
        checks=["is_silent(13, 12, 15) == True", "is_silent(23, 22, 7) == True", "is_silent(3, 22, 7) == True", "is_silent(12, 22, 7) == False"],
        hint="From 22 until 7: can a number be at least 22 and less than 7?",
        fix=[("    return start <= hour < end\n", "    if start <= end:\n        return start <= hour < end\n    return hour >= start or hour < end\n")],
        why="If the end is the smaller number, the time goes past midnight. Then an hour counts if it's in the evening or in the morning, so it's `or` and not `and`.",
    ),
]
