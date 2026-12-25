name = "Mixed units"
idea = "Two numbers are put together that don't count the same thing: minutes and hours, cents and euros, or 20 and 20 percent."
clues = [
    "The result is 60, 100 or 1000 times too big or too small.",
    "Names such as `time`, `price` or `limit` don't say the unit.",
    "Every function is right on its own, and together they're wrong.",
]
test = "Write the unit next to every number in the line."
tags = ["unit mismatch"]
rules = ["password-reset:total_age", "aggregate-transactions:rounded_down"]

example = dict(
    file="trip.py",
    story="`arrival` returns the minute of the day when you arrive. 10 o'clock is minute 600.",
    code=r'''
def arrival(start, km, km_per_hour):
    """The minute of the day when you arrive."""
    return start + km / km_per_hour
''',
    checks=["arrival(600, 0, 50) == 600", "arrival(600, 100, 50) == 720"],
    look="100 km at 50 km per hour take 2 hours, so you arrive at minute 720. The result says 602.",
    suspect=("`start` counts minutes. The other part counts hours.", "start + km / km_per_hour"),
    test=("Work out only the second part. 2.0 what?", ["100 / 50"]),
    fix=[("km / km_per_hour", "km / km_per_hour * 60")],
    why="Both sides of a `+` need the same unit. With names such as `start_minute`, you see it before it goes wrong.",
)

problems = [
    dict(
        title="20 percent off", level="easy", file="discount.py",
        story="Prices are in cents, discounts are in percent.",
        code=r'''
def reduced(cents, percent):
    """The price after a discount."""
    return cents - percent
''',
        checks=["reduced(100, 20) == 80", "reduced(500, 20) == 400", "reduced(500, 0) == 500"],
        hint="Why is the first check right and the second one wrong? 20 percent of what?",
        fix=[("return cents - percent", "return cents - cents * percent // 100")],
        why="20 percent isn't 20 cents. Only for a price of 100 the two are the same, and that is the example everybody tries first.",
    ),
    dict(
        title="Link for ten minutes", level="medium", file="link.py",
        story="A link to reset a password works for a few minutes after it was sent.",
        code=r'''
from datetime import datetime


def is_expired(sent, now, minutes):
    """True if more than `minutes` minutes have gone by."""
    return (now - sent).seconds > minutes * 60
''',
        checks=["sent, now = datetime(2026, 5, 1, 10, 0), datetime(2026, 5, 1, 10, 5)\nis_expired(sent, now, 10) == False",
                "sent, now = datetime(2026, 5, 1, 10, 0), datetime(2026, 5, 1, 10, 20)\nis_expired(sent, now, 10) == True",
                "sent, now = datetime(2026, 5, 1, 10, 0), datetime(2026, 5, 2, 10, 5)\nis_expired(sent, now, 10) == True"],
        hint="The last link is one day and five minutes old. A time difference has `.days` and `.seconds`. What is in each of them?",
        fix=[("(now - sent).seconds", "(now - sent).total_seconds()")],
        why="`.seconds` is only what is left after the full days, here 300. `.total_seconds()` is the whole time.",
    ),
]
