from datetime import date

import pytest

from invoice import invoice, total
from pricing import PriceBook
from subscription import Subscription

D = date


def book(**plans):
    prices = PriceBook()
    for plan, cents in plans.items():
        prices.set_price(plan, cents, D(2026, 1, 1))
    return prices


def amounts(lines):
    return [line["amount"] for line in lines]


def test_full_month():
    lines = invoice(Subscription("basic", D(2026, 4, 1)), book(basic=3000), 2026, 4)
    assert amounts(lines) == [3000]
    assert lines[0]["days"] == 30


def test_not_subscribed_yet():
    lines = invoice(Subscription("basic", D(2026, 5, 1)), book(basic=3000), 2026, 4)
    assert lines == []


def test_starting_mid_month():
    lines = invoice(Subscription("basic", D(2026, 4, 16)), book(basic=3000), 2026, 4)
    assert amounts(lines) == [1500]


def test_plan_change_splits_the_month():
    sub = Subscription("basic", D(2026, 1, 1))
    sub.change_plan("pro", D(2026, 4, 11))
    lines = invoice(sub, book(basic=3000, pro=6000), 2026, 4)
    assert [(l["plan"], l["days"]) for l in lines] == [("basic", 10), ("pro", 20)]
    assert total(lines) == 1000 + 4000


def test_changes_must_be_in_order():
    sub = Subscription("basic", D(2026, 1, 1))
    sub.change_plan("pro", D(2026, 4, 11))
    with pytest.raises(ValueError):
        sub.change_plan("basic", D(2026, 4, 1))


def test_cancellation_day_is_billed():
    sub = Subscription("basic", D(2026, 1, 1))
    sub.cancel(D(2026, 4, 15))
    lines = invoice(sub, book(basic=3000), 2026, 4)
    assert amounts(lines) == [1500]
    assert lines[0]["end"] == D(2026, 4, 15)


def test_price_increase_mid_month():
    prices = book(basic=3000)
    prices.set_price("basic", 6000, D(2026, 4, 21))
    lines = invoice(Subscription("basic", D(2026, 1, 1)), prices, 2026, 4)
    assert amounts(lines) == [2000, 2000]


def test_back_filled_price_history():
    prices = PriceBook()
    prices.set_price("basic", 6000, D(2026, 6, 1))   # announced first
    prices.set_price("basic", 3000, D(2026, 1, 1))   # back-filled later
    price = prices.price_on("basic", D(2026, 7, 4))
    assert price == 6000


def test_partial_month_rounds_to_nearest_cent():
    # 2 days of a $10.00 plan in a 30-day month is 66.67 cents.
    lines = invoice(Subscription("basic", D(2026, 4, 29)), book(basic=1000), 2026, 4)
    assert amounts(lines) == [67]
