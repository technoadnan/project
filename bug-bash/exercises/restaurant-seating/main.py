from host import HostStand
from models import Party, Table


def demo():
    stand = HostStand([Table(1, 2), Table(2, 4), Table(3, 6)])
    for party in [Party("Ito", 4), Party("Okafor", 2, vip=True), Party("Silva", 6)]:
        stand.waitlist.add(party)
    while (seated := stand.seat_next()) is not None:
        party, table = seated
        print(f"{party.name} ({party.size}) -> table {table.number}")


if __name__ == "__main__":
    demo()
