import pytest

from host import HostStand
from models import Party, Table
from waitlist import Waitlist


def stand_with(tables, parties):
    stand = HostStand(tables)
    for p in parties:
        stand.waitlist.add(p)
    return stand


def test_vips_first_then_arrival_order():
    wl = Waitlist()
    a, b, c, d = Party("A", 2), Party("B", 2, vip=True), Party("C", 2), Party("D", 2, vip=True)
    for p in (a, b, c, d):
        wl.add(p)
    assert wl.in_order() == [b, d, a, c]
    assert wl.position(a) == 3


def test_seats_first_in_line():
    alice = Party("Alice", 2)
    stand = stand_with([Table(1, 4)], [alice, Party("Bob", 2)])
    assert stand.seat_next() == (alice, Table(1, 4))
    assert len(stand.waitlist) == 1


def test_nobody_fits():
    stand = stand_with([Table(1, 2)], [Party("Big", 8)])
    assert stand.seat_next() is None


def test_smallest_table_that_fits():
    stand = stand_with([Table(1, 8), Table(2, 4), Table(3, 4)], [Party("Ito", 3)])
    party, table = stand.seat_next()
    assert table.number == 2


def test_later_party_seated_when_front_does_not_fit():
    big, small = Party("Big", 6), Party("Small", 2)
    stand = stand_with([Table(1, 2)], [big, small])
    seated = stand.seat_next()
    assert seated == (small, Table(1, 2))
    assert stand.waitlist.position(big) == 1


def test_same_name_parties_are_different_parties():
    first, second = Party("Smith", 2), Party("Smith", 2)
    stand = stand_with([Table(1, 2)], [first, second])
    stand.seat_next()
    assert len(stand.waitlist) == 1
    assert stand.waitlist.position(second) == 1


def test_table_frees_up():
    first, second = Party("Ana", 2), Party("Bo", 2)
    stand = stand_with([Table(1, 2)], [first, second])
    stand.seat_next()
    assert stand.seat_next() is None
    stand.leave(1)
    assert stand.seat_next() == (second, Table(1, 2))
    with pytest.raises(ValueError):
        stand.leave(9)
