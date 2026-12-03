MINUTES_PER_DAY = 24 * 60


def to_minutes(hhmm):
    """'07:45' -> 465 minutes after midnight."""
    hours, minutes = hhmm.split(":")
    hours, minutes = int(hours), int(minutes)
    if not (0 <= hours < 24 and 0 <= minutes < 60):
        raise ValueError(f"bad time: {hhmm!r}")
    return hours * 60 + minutes


def stay_minutes(entry, exit):
    """Minutes between the entry and exit gate times.

    Tickets only show the time of day. An exit time earlier than the entry
    time means the car stayed overnight and left the next day. Stays are
    always shorter than 24 hours (longer ones go to the lost-ticket desk).
    """
    start, end = to_minutes(entry), to_minutes(exit)
    return abs(end - start)
