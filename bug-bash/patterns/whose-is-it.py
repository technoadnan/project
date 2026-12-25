name = "Whose is it?"
idea = "The code checks if a thing exists, but not if it belongs to the person who asks."
clues = [
    "Change the number in the address, and you see somebody else's data.",
    "A function gets the user and never uses it.",
    "The list only shows your own things, but you can open any of them.",
]
test = "Do the same thing as somebody else."
tags = ["authorization", "permission", "access"]
rules = ["url-shortener:owner_only", "reservation-incident:own_only", "watchlists:owner_only", "comment-moderation:owner_only"]

example = dict(
    file="notes.py",
    story="Everybody can read their own notes. For all others, `read` raises `LookupError`.",
    code=r'''
NOTES = {
    1: {"owner": "ana", "text": "buy milk"},
    2: {"owner": "ben", "text": "call mum"},
}


def read(user, number):
    """The text of one of your notes."""
    if number not in NOTES:
        raise LookupError("there is no such note")
    return NOTES[number]["text"]
''',
    checks=['read("ana", 1) == "buy milk"', 'read("ana", 9) raises LookupError', 'read("ana", 2) raises LookupError'],
    look="Ana asks for note 2 and gets it. It's Ben's note.",
    suspect=("The function knows who asks, but it only checks if the note exists.", ["def read(user, number)", "if number not in NOTES"]),
    test=("Ask for the same note as three people.", ['[read(user, 2) for user in ["ana", "ben", "cem"]]']),
    fix=[("if number not in NOTES:", 'if number not in NOTES or NOTES[number]["owner"] != user:')],
    why="The error is the same as for a note that doesn't exist. That way, nobody finds out which numbers are in use.",
)

problems = [
    dict(
        title="Delete a comment", level="easy", file="comments.py",
        story="Only the person who wrote a comment can delete it. `authors` says who wrote which comment. Without a login, `user` is `None`.",
        code=r'''
def delete(authors, number, user):
    """Deletes your own comment. True if it worked."""
    if user is None or number not in authors:
        return False
    del authors[number]
    return True
''',
        checks=['delete({1: "ana", 2: "ben"}, 1, "ana") == True', 'delete({1: "ana", 2: "ben"}, 1, None) == False',
                'delete({1: "ana", 2: "ben"}, 1, "ben") == False'],
        hint="Ben is logged in, and comment 1 exists. Which question has nobody asked?",
        fix=[("if user is None or number not in authors:", "if user is None or authors.get(number) != user:")],
        why="“Are you logged in?” is only the first question. The second one is “is this yours?”.",
    ),
    dict(
        title="A new order", level="medium", file="shop.py",
        story="`new_order` makes an order from a form in the browser. It belongs to the user, and it isn't paid yet.",
        code=r'''
def new_order(user, form):
    """A new order. It belongs to the user and isn't paid."""
    order = {"owner": user, "paid": False}
    order.update(form)
    return order
''',
        checks=['new_order("ana", {"item": "tea"}) == {"owner": "ana", "paid": False, "item": "tea"}',
                'new_order("ana", {"item": "tea", "paid": True})["paid"] == False',
                'new_order("ana", {"item": "tea", "owner": "ben"})["owner"] == "ana"'],
        hint="People can send any fields they like, also ones that your form doesn't have. Who wins if a field is there twice?",
        fix=[('    order = {"owner": user, "paid": False}\n    order.update(form)\n    return order\n',
              '    return {**form, "owner": user, "paid": False}\n')],
        why="What you know yourself comes last, so nobody can overwrite it. It's even safer to take only the fields you expect, one by one.",
    ),
]
