name = "Swallowed error"
idea = "An `except` catches the problem and says nothing, so a failure looks like a success."
clues = [
    "There's no error message, and still something is missing.",
    "`except Exception:` with `pass`, or with a harmless value.",
    "It says “saved”, but nothing was saved.",
]
test = "Make the line inside `try` fail. What does the caller find out?"
tags = ["exception", "try except"]
rules = ["comment-moderation:fail_closed", "inventory-api:stored", "image-pipeline:isolated", "tool-calling-agent:errors_are_results"]

example = dict(
    file="total.py",
    story="`total` adds up prices from a file. If one of them isn't a number, the caller has to know: `ValueError`.",
    code=r'''
def total(prices):
    """The sum of prices such as "3" and "4"."""
    result = 0
    for price in prices:
        try:
            result += int(price)
        except ValueError:
            pass
    return result
''',
    checks=['total(["3", "4"]) == 7', 'total(["3", "4 euros"]) raises ValueError'],
    look="“4 euros” isn't a number. The result is 3, and nobody says that something is missing.",
    suspect=("`pass` means: forget that anything happened.", ["except ValueError", "pass"]),
    test=("Run the line without the `try` around it.", ['int("4 euros")']),
    fix=[("        try:\n            result += int(price)\n        except ValueError:\n            pass\n", "        result += int(price)\n")],
    why="A wrong total without a warning is worse than an error. Only catch an error where you can do something about it.",
)

problems = [
    dict(
        title="First word", level="easy", file="first.py",
        story="`first_word` returns the first word of a text in small letters, and an empty text if there is none.",
        code=r'''
def first_word(text):
    """The first word in small letters, or ""."""
    try:
        return text.split()[0].lowercase()
    except Exception:
        return ""
''',
        checks=['first_word("") == ""', 'first_word("Hello Ana") == "hello"'],
        hint="Change `except Exception` to `except IndexError` and run the checks again. Now Python tells you what is wrong.",
        fix=[(".lowercase()", ".lower()"), ("except Exception:", "except IndexError:")],
        why="The `except` was meant for empty texts, but it also hid a mistake in the code: `lowercase` doesn't exist. Name the error that you expect, and all the others stay visible.",
    ),
    dict(
        title="Mail to everybody", level="medium", file="mails.py",
        story="`send_all` sends a mail to everybody and returns the names it didn't work for. If one mail fails, the others are still sent.",
        code=r'''
def send_all(names, send):
    """Sends all the mails. Returns the names that failed."""
    failed = []
    for name in names:
        try:
            send(name)
        except OSError:
            break
    return failed
''',
        checks=['sent = []\nsend_all(["Ana", "Ben"], sent.append)\nsent == ["Ana", "Ben"]',
                'def send(name):\n    if name == "Ana":\n        raise OSError("no connection")\nsend_all(["Ana", "Ben"], send) == ["Ana"]',
                'sent = []\ndef send(name):\n    if name == "Ana":\n        raise OSError("no connection")\n    sent.append(name)\nsend_all(["Ana", "Ben"], send)\nsent == ["Ben"]'],
        hint="Two things go wrong when a mail fails: one for Ben, and one for the person who called `send_all`.",
        fix=[("            break\n", "            failed.append(name)\n")],
        why="One failure doesn't have to stop the others. But it has to show up somewhere: in the result, in a log or on the screen.",
    ),
]
