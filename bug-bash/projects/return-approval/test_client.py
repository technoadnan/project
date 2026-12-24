"""Scratch file: evaluates the lines of last week with `python test_client.py`."""

import os

from policy import evaluate

PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "returns.txt")

if __name__ == "__main__":
    with open(PATH, encoding="utf-8") as lines:
        for result in evaluate(lines):
            print(result)
