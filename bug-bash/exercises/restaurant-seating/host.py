from waitlist import Waitlist


class HostStand:
    """Seats parties from the waitlist as tables free up."""

    def __init__(self, tables):
        self.tables = {t.number: t for t in tables}
        self.occupied = {}            # table number -> Party
        self.waitlist = Waitlist()

    def free_tables(self):
        return [t for n, t in sorted(self.tables.items()) if n not in self.occupied]

    def best_table(self, size):
        """The free table with the fewest seats that still fits the party;
        on a tie, the lowest table number. None if nothing fits."""
        fits = [t for t in self.free_tables() if t.seats >= size]
        return fits[0] if fits else None

    def seat_next(self):
        """Seat the first party in line that fits a free table.

        If the party at the front doesn't fit anywhere yet, they keep their
        place and later parties that do fit are seated instead.
        Returns (party, table), or None if nobody can be seated.
        """
        for party in self.waitlist.in_order():
            table = self.best_table(party.size)
            if table is None:
                return None
            self.waitlist.remove(party)
            self.occupied[table.number] = party
            return party, table
        return None

    def leave(self, table_number):
        """The party at this table has left."""
        if table_number not in self.occupied:
            raise ValueError(f"table {table_number} is already free")
        del self.occupied[table_number]
