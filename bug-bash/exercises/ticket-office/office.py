EXTRAS = {"programme": 500, "coat check": 200}


class NotFound(LookupError):
    pass


class SoldOut(Exception):
    pass


def buy(db, customer, show_id, tickets, pay, extras=()):
    """Sell tickets, and return the number of the order.

    `pay(amount)` takes the money and raises an error if it doesn't get any.
    It can take a minute, because the customer types in the number of a card.
    """
    show = db.execute("SELECT * FROM shows WHERE id = ?", (show_id,)).fetchone()
    if show is None:
        raise NotFound(f"there is no show {show_id}")
    amount = tickets * show["price"] + sum(EXTRAS[name] for name in extras)
    if show["seats_left"] < tickets:
        raise SoldOut(f"there are no {tickets} seats left for {show['title']}")
    pay(amount)
    db.execute("UPDATE shows SET seats_left = seats_left - ? WHERE id = ?", (tickets, show_id))
    order_id = db.execute(
        "INSERT INTO orders (show_id, customer, tickets, paid, state) VALUES (?, ?, ?, ?, 'paid')",
        (show_id, customer, tickets, amount),
    ).lastrowid
    for name in extras:
        db.execute("INSERT INTO extras (order_id, name, price) VALUES (?, ?, ?)", (order_id, name, EXTRAS[name]))
    return order_id


def refund(db, customer, order_id):
    """Take the customer's order back. Returns how much money they get, in cents."""
    order = db.execute(
        "SELECT * FROM orders WHERE id = ? AND state = 'paid'",
        (order_id,),
    ).fetchone()
    if order is None:
        raise NotFound(f"there is no order {order_id}")
    db.execute("UPDATE orders SET state = 'refunded' WHERE id = ?", (order_id,))
    db.execute("UPDATE shows SET seats_left = seats_left + ? WHERE id = ?", (order["tickets"], order["show_id"]))
    return order["paid"]
