from channels import make_senders
from scheduler import Scheduler


class UnknownChannel(ValueError):
    pass


class ReminderService:
    """Takes requests from the calendar app, and sends the reminders on time."""

    def __init__(self, gateways):
        self.senders = make_senders(gateways)
        self.scheduler = Scheduler()
        self.known = set()

    def remind(self, key, time, channel, address, text):
        """Plan a reminder. The app sends a key with each request, and if it
        gets no answer, it sends the same request again.

        Returns True if the reminder is new. Raises UnknownChannel."""
        if key in self.known:
            return False
        if channel not in self.senders:
            raise UnknownChannel(f"there is no channel {channel!r}")
        send = self.senders[channel]
        self.scheduler.at(time, lambda: send(address, text))
        return True

    def tick(self, now):
        """Send what is due. Runs once a minute."""
        return self.scheduler.run_due(now)
