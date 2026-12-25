"""Scratch file: recommendations for the sample users with `python test_client.py`."""

import json
from pathlib import Path

from recommend import genre_weights, recommend

DATA = Path(__file__).resolve().parent / "data"

if __name__ == "__main__":
    catalog = json.loads((DATA / "catalog.json").read_text())
    for user in json.loads((DATA / "users.json").read_text()):
        print(f"\n{user['name']}: {genre_weights(catalog, user)}")
        for movie in recommend(catalog, user, limit=5):
            print(f"  {movie['score']:5}  {movie['popularity']:3}  {movie['id']:3}  {movie['title']}  {movie['genres']}")
