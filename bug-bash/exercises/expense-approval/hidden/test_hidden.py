from checks import approver, daily_totals
from money import dollars, parse_amount


def test_every_cent():
    """Every amount from $0.00 to $99.99 survives"""
    assert [cents for cents in range(10000) if parse_amount(dollars(cents)) != cents] == []


def test_add_up():
    """Only expenses of the same day and category are added up"""
    day = "2026-03-02"
    spent = [("meals", 100), ("supplies", 7), ("meals", 20), ("meals", 3)]
    assert daily_totals([{"date": day, "category": c, "amount": a} for c, a in spent]) == {(day, "meals"): 123, (day, "supplies"): 7}


def test_cents_and_dollars():
    """The approver changes one cent above each limit"""
    assert [approver(cents) for cents in (50000, 50001, 500000, 500001)] == ["manager", "director", "director", "vp"]
