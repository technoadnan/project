name = "Same or equal"
idea = "Two values look the same, but Python says they aren't: `is` instead of `==`, a text instead of a number, or a capital letter."
clues = [
    "Printed, both look the same. Compared, they're different.",
    "`is` next to a list, a text or a number.",
    "One value comes from a form, a file or a web address.",
]
test = "Compare two values that look the same but come from different places."
tags = ["identity vs equality"]
rules = ["movie-recommendation:text_keys", "return-risk:no_bools", "keyword-blocking:any_case", "http-redirects:any_case"]

example = dict(
    file="lottery.py",
    story="A lottery ticket wins if its numbers are the ones that were drawn.",
    code=r'''
def wins(ticket, drawn):
    """True if the ticket has the right numbers."""
    return ticket is drawn
''',
    checks=["wins([3, 8], [3, 9]) == False", "wins([3, 8], [3, 8]) == True"],
    look="The numbers are the same, and the ticket still doesn't win.",
    suspect=("`is` doesn't look at the numbers. It asks if both names belong to one single list.", "ticket is drawn"),
    test=("Make two lists with the same numbers.", ["[3, 8] == [3, 8]", "[3, 8] is [3, 8]"]),
    fix=[("ticket is drawn", "ticket == drawn")],
    why="Use `==` to compare values. `is` is right for `None`, because there is only one `None`.",
)

problems = [
    dict(
        title="Quiz answers", level="easy", file="quiz.py",
        story="`answers` has the right number for every question. What the player types in comes from a text field.",
        code=r'''
def is_right(answers, question, typed):
    """True if the player typed the right number."""
    return answers[question] == typed
''',
        checks=['is_right({"6 x 7": 42}, "6 x 7", "42") == True', 'is_right({"6 x 7": 42}, "6 x 7", "41") == False',
                'is_right({"6 x 7": 42}, "6 x 7", "no idea") == False'],
        hint="A text field always gives you a text. What is `42 == \"42\"`?",
        fix=[("answers[question] == typed", "str(answers[question]) == typed")],
        why="The number 42 and the text “42” are never equal. Bring both to the same type first. `int(typed)` would do it, too, but it fails for “no idea”.",
    ),
    dict(
        title="Newsletter", level="medium", file="news.py",
        story="In an e-mail address, capital letters make no difference. Nobody gets the newsletter twice.",
        code=r'''
class Newsletter:
    def __init__(self):
        self.addresses = []

    def subscribe(self, address):
        """False if this address is on the list already."""
        if address in self.addresses:
            return False
        self.addresses.append(address.lower())
        return True
''',
        checks=['news = Newsletter()\nnews.subscribe("ana@mail.com")\nnews.subscribe("ana@mail.com") == False',
                'news = Newsletter()\nnews.subscribe("Ana@mail.com")\nnews.subscribe("Ana@mail.com") == False',
                'news = Newsletter()\nnews.subscribe("Ana@mail.com") == True'],
        hint="What is on the list after the first call? And what does the `if` look for in the second one?",
        fix=[("        if address in self.addresses:\n", "        address = address.lower()\n        if address in self.addresses:\n"),
             ("append(address.lower())", "append(address)")],
        why="“ana@mail.com” was on the list, and the code looked for “Ana@mail.com”. Clean up a value once, as soon as it comes in. Then use only the clean one.",
    ),
]
