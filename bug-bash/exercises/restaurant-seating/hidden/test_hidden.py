from host import HostStand
from models import Party, Table
from waitlist import Waitlist


def test_best_fit():
    """Small parties don't take big tables"""
    stand = HostStand([Table(4, 2), Table(1, 6), Table(3, 4), Table(2, 4)])
    assert [stand.best_table(size).number for size in (1, 3, 5)] == [4, 2, 1]


def test_keep_looking():
    """The last party in line is seated when it is the only one that fits"""
    stand = HostStand([Table(1, 2)])
    parties = [Party("A", 5), Party("B", 4), Party("C", 3), Party("D", 1)]
    for party in parties:
        stand.waitlist.add(party)
    assert stand.seat_next() == (parties[3], Table(1, 2))
    assert stand.waitlist.in_order() == parties[:3]


def test_two_smiths():
    """Of three parties that look the same, only one leaves the list"""
    line, smiths = Waitlist(), [Party("Smith", 2) for _ in range(3)]
    for party in smiths:
        line.add(party)
    line.remove(smiths[1])
    assert [line.position(party) for party in (smiths[0], smiths[2])] == [1, 2]
