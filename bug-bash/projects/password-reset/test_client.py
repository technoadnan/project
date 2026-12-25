"""Scratch file: play through a reset with `python test_client.py`."""

from datetime import datetime, timedelta, timezone

from config import load_settings
from reset import ResetError, ResetService
from store import UserStore, new_user

if __name__ == "__main__":
    now = datetime.now(timezone.utc)
    service = ResetService(UserStore([new_user("ada", "old-password")]),
                           load_settings({"AUTH_URL": "http://localhost:8080/Accounts/"}), clock=lambda: now)
    link = service.request_reset("ada")
    code = link.split("code=")[1]
    print("link:", link)
    service.reset_password("ada", code, "new-password")
    print("login with the new password:", service.login("ada", "new-password"))
    for wait in (timedelta(0), timedelta(seconds=30), timedelta(days=1)):
        now += wait
        try:
            service.reset_password("ada", code, "new-password")
            print(f"used again after {wait}: accepted")
        except ResetError as exc:
            print(f"used again after {wait}: {exc}")
