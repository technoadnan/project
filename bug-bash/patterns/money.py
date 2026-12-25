name = "Money and rounding"
idea = "Numbers such as 19.99 can't be stored exactly. Cents get lost, or something is rounded in the wrong way."
clues = [
    "A result such as 0.30000000000000004.",
    "The total is off by one cent.",
    "`int(price * 100)`, or `==` between two decimal numbers.",
]
test = "Try 19.99, and an amount that ends in exactly half a cent."
tags = ["float money", "rounding"]
rules = ["split-the-bill:half_up", "payment-reconciliation:exact_cents", "shopping-cart:exact_totals", "aggregate-transactions:exact"]

example = dict(
    file="cents.py",
    story="`to_cents` turns a price such as 19.99 into 1999 cents.",
    code=r'''
def to_cents(price):
    """The price in whole cents."""
    return int(price * 100)
''',
    checks=["to_cents(5.0) == 500", "to_cents(0.25) == 25", "to_cents(19.99) == 1999"],
    look="5.00 and 0.25 are right. 19.99 gives 1998, and one cent is gone.",
    suspect=("`int` cuts off everything after the point.", "int(price * 100)"),
    test=("Look at the number just before it's cut.", ["19.99 * 100", "round(19.99 * 100)"]),
    fix=[("int(price * 100)", "round(price * 100)")],
    why="19.99 is stored as a tiny bit less, and `int` cuts instead of rounding. It's even better to count in whole cents from the start.",
)

problems = [
    dict(
        title="Enough money", level="easy", file="wallet.py",
        story="`can_pay` says if the money in the wallet is enough for all the prices.",
        code=r'''
def can_pay(prices, wallet):
    """True if the wallet has enough for everything."""
    total = 0
    for price in prices:
        total += price
    return total <= wallet
''',
        checks=["can_pay([0.5, 0.25], 1.0) == True", "can_pay([1.1, 2.2], 3.3) == True", "can_pay([1.1, 2.2], 3.2) == False"],
        hint="Add a line with `print(total)`, and run the checks again.",
        fix=[("        total += price\n    return total <= wallet\n", "        total += round(price * 100)\n    return total <= round(wallet * 100)\n")],
        why="1.1 + 2.2 gives 3.3000000000000003, and that is more than 3.3. Whole cents can be added and compared without any surprise.",
    ),
    dict(
        title="Half a cent", level="medium", file="tax.py",
        story="`tax` works out the tax in cents. Half a cent is always rounded up.",
        code=r'''
def tax(cents, percent):
    """The tax in cents. Half a cent is rounded up."""
    return round(cents * percent / 100)
''',
        checks=["tax(100, 19) == 19", "tax(150, 5) == 8", "tax(50, 5) == 3"],
        hint="7.5 becomes 8, and 2.5 becomes 2. What is special about the 8 and the 2?",
        fix=[("round(cents * percent / 100)", "(cents * percent + 50) // 100")],
        why="Python rounds a half to the nearest even number, so 2.5 becomes 2. `+ 50` before `// 100` rounds every half up, and it needs only whole numbers.",
    ),
]
