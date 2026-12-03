from datetime import date

from invoice import invoice, total
from pricing import PriceBook
from subscription import Subscription


def demo():
    prices = PriceBook()
    prices.set_price("basic", 900, date(2026, 1, 1))
    prices.set_price("pro", 2900, date(2026, 1, 1))
    sub = Subscription("basic", date(2026, 3, 1))
    sub.change_plan("pro", date(2026, 3, 18))
    lines = invoice(sub, prices, 2026, 3)
    for line in lines:
        print(f"{line['plan']:6} {line['start']} - {line['end']}  {line['amount'] / 100:.2f}")
    print("total", total(lines) / 100)


if __name__ == "__main__":
    demo()
