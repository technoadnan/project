name = "Changing while looping"
idea = "The loop removes something from the list that it's walking through, so it skips the next item."
clues = [
    "Some of the matches are gone, and others are still there.",
    "It fails when two matches are next to each other.",
    "`RuntimeError: dictionary changed size during iteration`.",
]
test = "Put two matches next to each other."
tags = ["remove", "delete"]
rules = ["transactions-list:only_hides"]

example = dict(
    file="posts.py",
    story="`remove_drafts` takes all drafts out of a list of posts.",
    code=r'''
def remove_drafts(posts):
    """The posts without the drafts."""
    for post in posts:
        if post == "draft":
            posts.remove(post)
    return posts
''',
    checks=['remove_drafts(["news", "draft", "tips"]) == ["news", "tips"]', 'remove_drafts(["draft", "draft", "tips"]) == ["tips"]'],
    look="One draft is removed. When there are two in a row, one of them stays.",
    suspect=("The loop takes item 0, then item 1, then item 2. After `remove`, all the others move up one place, and the loop doesn't know.",
             ["for post in posts", "posts.remove(post)"]),
    test=("Write down which posts the loop really sees.",
          ['posts, seen = ["draft", "draft", "tips"], []\nfor post in posts:\n    seen.append(post)\n    if post == "draft":\n        posts.remove(post)\nseen']),
    fix=[('    for post in posts:\n        if post == "draft":\n            posts.remove(post)\n    return posts\n',
          '    return [post for post in posts if post != "draft"]\n')],
    why="A new list with everything that stays is the simplest way. If it has to be the same list, walk over a copy: `for post in list(posts):`.",
)

problems = [
    dict(
        title="Sold out", level="easy", file="shop.py",
        story="`remove_sold_out` deletes everything from the stock that has 0 pieces left.",
        code=r'''
def remove_sold_out(stock):
    """The stock without the empty items."""
    for item in stock:
        if stock[item] == 0:
            del stock[item]
    return stock
''',
        checks=['remove_sold_out({"tea": 3, "milk": 2}) == {"tea": 3, "milk": 2}', 'remove_sold_out({"tea": 0, "milk": 2}) == {"milk": 2}',
                'remove_sold_out({"tea": 0, "milk": 0}) == {}'],
        hint="Python tells you what is wrong. What could the loop walk over instead of the dict itself?",
        fix=[("for item in stock:", "for item in list(stock):")],
        why="A dict stops with an error when it changes during the loop. `list(stock)` writes down all the names first, and then the dict can change.",
    ),
    dict(
        title="Ring once", level="medium", file="bell.py",
        story="Everybody who listens is called when the bell rings. A listener can take itself off the list while it's being called.",
        code=r'''
class Bell:
    def __init__(self):
        self.listeners = []

    def listen(self, listener):
        self.listeners.append(listener)

    def stop(self, listener):
        self.listeners.remove(listener)

    def ring(self):
        """Calls everybody who is listening."""
        for listener in self.listeners:
            listener()
''',
        checks=['bell, heard = Bell(), []\nbell.listen(lambda: heard.append("Ana"))\nbell.ring()\nheard == ["Ana"]',
                'bell, heard = Bell(), []\ndef ben():\n    heard.append("Ben")\n    bell.stop(ben)\nbell.listen(ben)\n'
                'bell.listen(lambda: heard.append("Ana"))\nbell.ring()\nheard == ["Ben", "Ana"]'],
        hint="Ben goes away while the bell is ringing. Which place on the list does Ana have now, and which one comes next in the loop?",
        fix=[("for listener in self.listeners:", "for listener in list(self.listeners):")],
        why="Nobody removes anything inside this loop, at least not where you can see it. The listener does it. Walking over a copy is safe, whatever the listeners do.",
    ),
]
