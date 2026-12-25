"""Scratch file: poke at the service with `python test_client.py`."""

from follows import FollowService

NIGHT_BUS = {"id": "m1", "title": "Night Bus", "actors": ["Kay Lund", "Ola Ray"]}

if __name__ == "__main__":
    service = FollowService()
    for user, actor in (("ada", "Kay Lund"), ("ada", "Ola Ray"), ("bob", "Kay Lund"), ("cy", "Kay Lund")):
        print(user, "follows", actor, service.follow(user, actor))
    print("cy unfollows:", service.unfollow("cy", "Kay Lund"))
    for attempt in range(2):
        print("import", attempt + 1, service.add_movie(NIGHT_BUS))
    for user in ("ada", "bob", "cy"):
        print(user, service.inbox(user))
