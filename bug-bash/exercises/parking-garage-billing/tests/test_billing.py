import pytest

from billing import fee
from clock import stay_minutes, to_minutes


def test_parses_times():
    assert to_minutes("00:00") == 0
    assert to_minutes("07:45") == 465
    with pytest.raises(ValueError):
        to_minutes("24:00")


def test_short_stay_is_free():
    assert fee("09:00", "09:10") == 0


def test_exactly_fifteen_minutes_is_free():
    amount = fee("09:00", "09:15")
    assert amount == 0


def test_every_started_hour_is_charged():
    assert fee("09:00", "09:16") == 3
    assert fee("09:00", "10:00") == 3
    assert fee("09:00", "10:01") == 6


def test_daily_cap():
    assert fee("06:00", "19:30") == 20


def test_overnight_stay():
    minutes = stay_minutes("23:30", "01:00")
    amount = fee("23:30", "01:00")
    assert minutes == 90
    assert amount == 6
