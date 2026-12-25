name = "Done twice"
idea = "The same message arrives a second time, because of a retry or a double click, and everything happens again."
clues = [
    "Somebody has paid twice, or got the same mail twice.",
    "It follows a timeout, a retry or an impatient click.",
    "Every message has an id, and nobody looks at it.",
]
test = "Send exactly the same message twice."
tags = ["idempotency", "retry", "duplicate"]
rules = ["payment-reconciliation:replay", "issue-service:replay", "tool-calling-agent:replay", "password-reset:one_time"]

example = dict(
    file="account.py",
    story="The bank reports every payment with an id. If it gets no answer in time, it sends the same report again.",
    code=r'''
class Account:
    def __init__(self):
        self.balance = 0

    def on_payment(self, payment_id, amount):
        """The bank calls this for every payment."""
        self.balance += amount
''',
    checks=['account = Account()\naccount.on_payment("p1", 50)\naccount.on_payment("p2", 50)\naccount.balance == 100',
            'account = Account()\naccount.on_payment("p1", 50)\naccount.on_payment("p1", 50)\naccount.balance == 50'],
    look="Two payments are right. But the same payment, reported twice, is also counted twice.",
    suspect=("Every payment has an id, and this method never looks at it.", ["def on_payment(self, payment_id, amount)", "self.balance += amount"]),
    test=("Send the same report three times.",
          ['account = Account()\nfor _ in range(3):\n    account.on_payment("p1", 50)\naccount.balance']),
    fix=[("        self.balance = 0\n", "        self.balance = 0\n        self.seen = set()\n"),
         ("        self.balance += amount\n", "        if payment_id in self.seen:\n            return\n        self.seen.add(payment_id)\n        self.balance += amount\n")],
    why="The id tells a repeated report from a new payment of the same amount. In a real service the ids are in the database, and they're saved together with the new balance.",
)

problems = [
    dict(
        title="Welcome mail", level="easy", file="signup.py",
        story="After signing up, people click a link to confirm their address, and get a welcome mail. Some click the link twice.",
        code=r'''
class Signup:
    def __init__(self):
        self.confirmed = set()
        self.mails = []

    def confirm(self, address):
        """Confirms the address and sends one welcome mail."""
        self.confirmed.add(address)
        self.mails.append(f"Welcome, {address}!")
        return "confirmed"
''',
        checks=['signup = Signup()\nsignup.confirm("ana@mail.com")\nsignup.mails == ["Welcome, ana@mail.com!"]',
                'signup = Signup()\nsignup.confirm("ana@mail.com")\nsignup.confirm("ana@mail.com")\nlen(signup.mails) == 1',
                'signup = Signup()\nsignup.confirm("ana@mail.com")\nsignup.confirm("ana@mail.com") == "confirmed"'],
        hint="Which part of `confirm` can happen again without any harm, and which part can't?",
        fix=[('        self.confirmed.add(address)\n        self.mails.append(f"Welcome, {address}!")\n',
              '        if address not in self.confirmed:\n            self.confirmed.add(address)\n            self.mails.append(f"Welcome, {address}!")\n')],
        why="Adding to a set twice changes nothing, but a mail is sent every time. The answer is still “confirmed”: for the person who clicks, everything is fine.",
    ),
    dict(
        title="Order again?", level="medium", file="orders.py",
        story="A shop app sends a key with every order. If the answer gets lost on the way, the app sends the same order with the same key again.",
        code=r'''
class Shop:
    def __init__(self):
        self.orders = []
        self.keys = set()

    def order(self, key, item):
        """Places an order and returns its number."""
        if key in self.keys:
            return None
        self.keys.add(key)
        self.orders.append(item)
        return len(self.orders)
''',
        checks=['shop = Shop()\nshop.order("k1", "tea")\nshop.order("k2", "tea") == 2',
                'shop = Shop()\nshop.order("k1", "tea")\nshop.order("k1", "tea")\nlen(shop.orders) == 1',
                'shop = Shop()\nshop.order("k1", "tea")\nshop.order("k1", "tea") == 1'],
        hint="There is only one order, and that's good. But what does the app find out when it asks for the second time?",
        fix=[("self.keys = set()", "self.answers = {}"),
             ("        if key in self.keys:\n            return None\n        self.keys.add(key)\n        self.orders.append(item)\n        return len(self.orders)\n",
              "        if key not in self.answers:\n            self.orders.append(item)\n            self.answers[key] = len(self.orders)\n        return self.answers[key]\n")],
        why="The app asks again because it never got the first answer. So keep the answer with the key, and give the same one again.",
    ),
]
