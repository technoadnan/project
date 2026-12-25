"""The campaigns of this month, and the sample data. Locked: the grader uses its own copy."""

import json
import os
from datetime import datetime

from rules import all_of, any_of, in_category, near_customer, this_weekend, under

DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data")

CAMPAIGNS = {
    "weekend": {
        "tiers": [all_of(near_customer(), this_weekend(), under(5000)), all_of(near_customer(), this_weekend())],
        "limit": 3,
        "fallback": near_customer(),
    },
    "culture": {
        "tiers": [all_of(near_customer(), in_category("theatre", "exhibition")), any_of(in_category("theatre"), None)],
        "limit": 4,
        "fallback": None,
    },
}


def load(name):
    """The events or customers from data/."""
    with open(os.path.join(DATA, f"{name}.json"), encoding="utf-8") as file:
        items = json.load(file)
    for item in items:
        if "starts" in item:
            item["starts"] = datetime.fromisoformat(item["starts"])
    return items
