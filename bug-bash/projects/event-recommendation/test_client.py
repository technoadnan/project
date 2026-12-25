"""Scratch file: recommendations for all customers with `python test_client.py`."""

from datetime import datetime

from campaigns import CAMPAIGNS, load
from recommender import recommend

NOW = datetime(2027, 3, 3, 12)  # a Wednesday

if __name__ == "__main__":
    for name, campaign in CAMPAIGNS.items():
        print(name)
        for customer in load("customers"):
            found = recommend(campaign, customer, load("events"), NOW)
            where = customer["shared_city"] or customer["home_city"]
            print(f"  {customer['id']} in {where}:", ", ".join(f"{e['id']} {e['starts']:%a %H:%M} {e['city']}" for e in found) or "nothing")
