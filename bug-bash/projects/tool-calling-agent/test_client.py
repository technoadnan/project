"""Scratch file: play one conversation with `python test_client.py`."""

import time

from agent import Agent


def weather(city):
    time.sleep(0.05 if city == "Oslo" else 0.01)
    return {"Oslo": -4, "Lisbon": 21}[city]


def scripted(*replies):
    """A model that says these things, one after the other."""
    waiting = list(replies)
    return lambda transcript: waiting.pop(0)


if __name__ == "__main__":
    model = scripted(
        {"calls": [{"id": "c1", "tool": "weather", "args": {"city": "Oslo"}},
                   {"id": "c2", "tool": "weather", "args": {"city": "Lisbon"}},
                   {"id": "c3", "tool": "weather", "args": {"city": "Atlantis"}}]},
        {"answer": "Take a coat for Oslo."},
    )
    done = Agent(model, {"weather": weather}).run("Where do I need a coat?")
    for message in done["transcript"]:
        print(message)
