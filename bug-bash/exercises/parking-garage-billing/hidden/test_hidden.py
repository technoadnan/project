from billing import fee
from clock import stay_minutes


def test_grace():
    """Fifteen minutes are free, sixteen are not"""
    assert [fee("12:00", exit) for exit in ("12:00", "12:14", "12:15", "12:16")] == [0, 0, 0, 3]


def test_overnight():
    """A stay over midnight is measured forwards"""
    assert stay_minutes("23:59", "00:01") == 2
    assert stay_minutes("18:00", "08:00") == 14 * 60
    assert stay_minutes("08:00", "18:00") == 10 * 60
