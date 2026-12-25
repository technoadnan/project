import pytest

from db import add_show, connect, seats_left
from office import NotFound, SoldOut, buy, refund
from report import sales


def test_seats_first():
    """While somebody is paying, the seats are taken, and nobody else pays for them"""
    db, paid = connect(), []
    show = add_show(db, "Jazz", 1000, 3)

    def slowly(amount):
        assert seats_left(db, show) == 1
        with pytest.raises(SoldOut):
            buy(db, "bo", show, 2, paid.append)
        buy(db, "cy", show, 1, paid.append)
        raise RuntimeError("card refused")

    with pytest.raises(RuntimeError):
        buy(db, "ana", show, 2, slowly)
    assert (paid, seats_left(db, show)) == ([1000], 2)


def test_own_order():
    """For everybody else, the order doesn't exist, and nothing changes"""
    db = connect()
    show = add_show(db, "Jazz", 1000, 3)
    orders = {name: buy(db, name, show, 1, lambda amount: None) for name in ("ana", "bo")}
    for name, order in (("bo", orders["ana"]), ("ana", orders["bo"]), ("", orders["ana"])):
        with pytest.raises(NotFound):
            refund(db, name, order)
    assert (seats_left(db, show), sales(db)) == (1, [("Jazz", 2, 0)])
    assert refund(db, "bo", orders["bo"]) == 1000


def test_counted_once():
    """Two orders of the same size, with several extras or none"""
    db = connect()
    jazz, magic = add_show(db, "Jazz", 1000, 90), add_show(db, "Magic", 1000, 90)
    for name, show, tickets, extras in (("ana", jazz, 2, ["programme", "programme", "coat check"]), ("bo", jazz, 2, []),
                                        ("cy", jazz, 2, ["programme"]), ("dan", magic, 4, ["coat check"] * 4)):
        buy(db, name, show, tickets, lambda amount: None, extras)
    assert sales(db) == [("Jazz", 6, 1700), ("Magic", 4, 800)]
