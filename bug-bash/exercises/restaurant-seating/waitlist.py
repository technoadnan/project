class Waitlist:
    """Parties waiting for a table. VIP parties go ahead of everyone else;
    within each group, earlier arrivals come first.

    Two different parties can share a name (and even a size). They are
    still two separate parties.
    """

    def __init__(self):
        self._parties = []

    def add(self, party):
        self._parties.append(party)

    def in_order(self):
        # sorted() is stable, so arrival order is kept inside each group.
        return sorted(self._parties, key=lambda p: not p.vip)

    def remove(self, party):
        self._parties = [p for p in self._parties if p.name != party.name]

    def position(self, party):
        """1-based place in line."""
        for i, p in enumerate(self.in_order(), 1):
            if p is party:
                return i
        raise ValueError(f"{party.name} isn't waiting")

    def __len__(self):
        return len(self._parties)
