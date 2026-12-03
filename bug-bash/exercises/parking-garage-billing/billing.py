import math

from clock import stay_minutes

FREE_MINUTES = 15   # stays of up to 15 minutes are free
HOURLY_RATE = 3     # dollars for every started hour
DAILY_CAP = 20      # no single stay costs more than this
LOST_TICKET = 40


def fee(entry, exit):
    """Dollars owed at the exit gate."""
    minutes = stay_minutes(entry, exit)
    if minutes < FREE_MINUTES:
        return 0
    hours = math.ceil(minutes / 60)
    return min(hours * HOURLY_RATE, DAILY_CAP)


def receipt(entry, exit):
    minutes = stay_minutes(entry, exit)
    return f"{entry} -> {exit}  {minutes // 60}h{minutes % 60:02d}m  ${fee(entry, exit)}"
