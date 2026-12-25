LIMITS = {"sms": 160, "push": 80}


def shorten(text, limit):
    """The text with at most `limit` characters. The last one is "…" if something is missing."""
    if limit is None or len(text) <= limit:
        return text
    return text[:limit - 1].rstrip() + "…"


def make_senders(gateways):
    """A function send(address, text) for every channel.

    `gateways` has the function that delivers the messages of a channel,
    for example {"mail": mail_server.deliver, "sms": sms_provider.deliver}.
    """
    senders = {}
    for channel, deliver in gateways.items():
        def send(address, text):
            deliver(address, shorten(text, LIMITS.get(channel)))
        senders[channel] = send
    return senders
