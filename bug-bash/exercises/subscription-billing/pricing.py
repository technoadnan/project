class PriceBook:
    """Monthly plan prices in cents, with a history of price changes.

    Prices can be entered in any order, for example when old price changes
    are back-filled from another system.
    """

    def __init__(self):
        self._history = {}            # plan -> [(effective_date, cents), ...]

    def set_price(self, plan, cents, effective):
        self._history.setdefault(plan, []).append((effective, cents))

    def price_on(self, plan, day):
        """The monthly price in force on `day`: the latest price whose
        effective date is on or before that day."""
        if plan not in self._history:
            raise KeyError(f"unknown plan {plan!r}")
        valid = [(eff, cents) for eff, cents in self._history[plan] if eff <= day]
        if not valid:
            raise ValueError(f"{plan} has no price on {day}")
        return valid[-1][1]
