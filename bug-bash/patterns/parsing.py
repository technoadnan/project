name = "Reading text"
idea = "The code takes a text apart in a way that is right for the example, but not for every text that can arrive."
clues = [
    "A value is cut off, because it contains the separator itself.",
    "An extra space or an empty line breaks it.",
    "`ValueError: too many values to unpack`.",
]
test = "Put the separator inside a value, then try two spaces in a row, then nothing."
tags = ["string parsing"]
rules = ["payment-reconciliation:memo_commas", "shipping-cost:strict_lines", "payment-validation:single_spaces", "password-reset:url_as_is"]

example = dict(
    file="settings.py",
    story="A settings file has lines such as `colour=red`. `read` returns the name and the value.",
    code=r'''
def read(line):
    """The name and the value of a line."""
    parts = line.split("=")
    return parts[0], parts[1]
''',
    checks=['read("colour=red") == ("colour", "red")', 'read("formula=a=b") == ("formula", "a=b")'],
    look="The second value should be “a=b”. Only the “a” has arrived.",
    suspect=("`split` cuts at every `=`, also at the one inside the value.", 'line.split("=")'),
    test=("Look at all the parts, not only at the first two.", ['"formula=a=b".split("=")', '"formula=a=b".split("=", 1)']),
    fix=[('line.split("=")', 'line.split("=", 1)')],
    why="Only the first `=` separates name and value. The `1` means “cut once”, and the rest stays in one piece.",
)

problems = [
    dict(
        title="Without the ending", level="easy", file="names.py",
        story="`title` returns the name of a file without `.txt` at the end.",
        code=r'''
def title(filename):
    """The name without .txt at the end."""
    return filename.rstrip(".txt")
''',
        checks=['title("plan.txt") == "plan"', 'title("test.txt") == "test"', 'title("notes.md") == "notes.md"'],
        hint="Try `\"test.txt\".rstrip(\"tx.\")`. Does the order of the characters matter to `rstrip`?",
        fix=[('rstrip(".txt")', 'removesuffix(".txt")')],
        why="`rstrip` doesn't look for an ending. It takes away every t, x and point from the end, also the last t of “test”. `removesuffix` removes exactly this ending.",
    ),
    dict(
        title="Remind me", level="medium", file="remind.py",
        story="In a chat, `/remind 10 buy milk` sends you “buy milk” in 10 minutes. `read` takes such a message apart.",
        code=r'''
def read(message):
    """The command, the minutes and the text."""
    command, minutes, text = message.split(" ")
    return command, int(minutes), text
''',
        checks=['read("/remind 10 tea") == ("/remind", 10, "tea")', 'read("/remind 10 buy milk") == ("/remind", 10, "buy milk")',
                'read("/remind  5 tea") == ("/remind", 5, "tea")'],
        hint="How many spaces really separate something here? Look up `maxsplit`, and what `split()` does without a separator.",
        fix=[('message.split(" ")', "message.split(maxsplit=2)")],
        why="Only the first two gaps separate something, and `maxsplit=2` cuts only there. Without a separator, `split` also takes several spaces as one gap.",
    ),
]
