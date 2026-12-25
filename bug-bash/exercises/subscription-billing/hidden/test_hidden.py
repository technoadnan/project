from datetime import date
from itertools import permutations

from invoice import invoice
from pricing import PriceBook
from subscription import Subscription


def test_last_day():
    """A subscription that starts and ends on one day is billed for that day"""
    sub = Subscription("basic", date(2026, 4, 1))
    sub.cancel(date(2026, 4, 1))
    assert [sub.plan_on(date(2026, 4, 1)), sub.plan_on(date(2026, 4, 2))] == ["basic", None]


def test_latest_price():
    """The order in which prices were entered never matters"""
    for history in permutations([(100, date(2026, 1, 1)), (200, date(2026, 3, 1)), (150, date(2026, 5, 1))]):
        prices = PriceBook()
        for cents, effective in history:
            prices.set_price("basic", cents, effective)
        assert [prices.price_on("basic", date(2026, month, 1)) for month in (2, 3, 4, 6)] == [100, 200, 200, 150]


def test_half_up():
    """Half a cent goes up, and less than that goes down"""
    amounts = []
    for cents in (15, 45, 14, 16):
        prices = PriceBook()
        prices.set_price("basic", cents, date(2026, 1, 1))
        amounts += [line["amount"] for line in invoice(Subscription("basic", date(2026, 4, 30)), prices, 2026, 4)]
    assert amounts == [1, 2, 0, 1]
