"""Scratch file: try your functions here with `python test_client.py`."""

from split import apply_tip, split_evenly

if __name__ == "__main__":
    total = apply_tip(4200, 18)
    print("with tip:", total)
    print("shares:  ", split_evenly(total, 4))
