import pytest

from checks import approver, missing_receipts, over_limit
from money import dollars, parse_amount
from report import review


def expense(date, category, cents, receipt=True):
    return {"date": date, "category": category, "amount": cents, "receipt": receipt}


def test_parse_simple_amounts():
    assert parse_amount("12.50") == 1250
    assert parse_amount("$1,200") == 120000
    with pytest.raises(ValueError):
        parse_amount(" $ ")


def test_parse_amount_keeps_every_cent():
    cents = [parse_amount(text) for text in ["19.99", "0.29", "4.35"]]
    assert cents == [1999, 29, 435]


def test_format_dollars():
    assert dollars(123456) == "$1,234.56"


def test_single_meal_over_limit():
    problems = over_limit([expense("2026-03-02", "meals", 8000)])
    assert problems == [("2026-03-02", "meals")]


def test_limit_is_per_day():
    problems = over_limit([expense("2026-03-02", "meals", 5000), expense("2026-03-03", "meals", 5000)])
    assert problems == []


def test_meals_add_up_within_a_day():
    problems = over_limit([expense("2026-03-02", "meals", 4000), expense("2026-03-02", "meals", 4000)])
    assert problems == [("2026-03-02", "meals")]


def test_travel_has_no_daily_limit():
    assert over_limit([expense("2026-03-02", "travel", 90000)]) == []


def test_receipts():
    found = missing_receipts([expense("d", "meals", 2500, False), expense("d", "meals", 2501, False)])
    assert [e["amount"] for e in found] == [2501]


def test_big_reports_go_to_the_vp():
    assert approver(500001) == "vp"


def test_small_report_goes_to_manager():
    result = review([("2026-03-02", "supplies", "$60.00", True)])
    assert result["problems"] == []
    assert result["route_to"] == "manager"


def test_report_with_problems_goes_back():
    result = review([("2026-03-02", "meals", "30.00", False)])
    assert result["route_to"] == "employee"
