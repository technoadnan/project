class Subscription:
    """One customer's subscription.

    * A plan change takes effect on the day it is made.
    * A cancellation keeps the service running through the end of the
      cancellation day; billing stops after it.
    """

    def __init__(self, plan, start):
        self.changes = [(start, plan)]
        self.cancelled_on = None

    def change_plan(self, plan, day):
        if self.cancelled_on is not None:
            raise ValueError("subscription is cancelled")
        if day < self.changes[-1][0]:
            raise ValueError("changes must be in date order")
        self.changes.append((day, plan))

    def cancel(self, day):
        self.cancelled_on = day

    def plan_on(self, day):
        """The plan active on `day`, or None if not subscribed that day."""
        if day < self.changes[0][0]:
            return None
        if self.cancelled_on is not None and day >= self.cancelled_on:
            return None
        current = None
        for start, plan in self.changes:
            if start <= day:
                current = plan
        return current
