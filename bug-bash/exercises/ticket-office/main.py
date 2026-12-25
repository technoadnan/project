from db import add_show, connect, seats_left
from office import NotFound, SoldOut, buy, refund
from report import sales


def card(customer):
    def pay(amount):
        print(f"{customer} pays {amount / 100:.2f} €")
    return pay


if __name__ == "__main__":
    db = connect()
    opera, magic = add_show(db, "Opera Night", 4500, 3), add_show(db, "Magic Show", 2000, 50)

    def slow_card(amount):
        print("Ana looks for her card ...")
        try:
            buy(db, "Bo", opera, 1, card("Bo"))
        except SoldOut as error:
            print(f"Bo is told: {error}")
        card("Ana")(amount)

    order = buy(db, "Ana", opera, 3, slow_card, extras=["programme", "coat check"])
    buy(db, "Cy", magic, 2, card("Cy"))
    print(f"Seats left for the opera: {seats_left(db, opera)}")
    for title, tickets, extras in sales(db):
        print(f"{title:14}{tickets} tickets, extras {extras / 100:.2f} €")
    try:
        print(f"Dan gets {refund(db, 'Dan', order) / 100:.2f} € for Ana's order")
    except NotFound as error:
        print(f"Dan is told: {error}")
