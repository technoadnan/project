"""Scratch file: poke at the service with `python test_client.py`."""

from reviews import ReviewError, ReviewService


def checker(text):
    if "outage" in text:
        raise TimeoutError
    return "awful" not in text


if __name__ == "__main__":
    service = ReviewService(checker)
    for text in ("Great kettle", "awful people", "during an outage", "Nice", "awful", "awful", "One more"):
        try:
            print("published:", service.create("ada", "kettle", text))
        except ReviewError as exc:
            print(f"{type(exc).__name__}: {text!r}")
        print("   strikes:", service.strikes("ada"))
