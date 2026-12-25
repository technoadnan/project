"""Scratch file: poke at the service with `python test_client.py`."""

from issues import IssueError, IssueService

if __name__ == "__main__":
    service = IssueService({"website": {"ada": "editor", "bob": "viewer"}})
    for attempt in range(2):
        issue, created = service.create("ada", "website", {"title": "Broken link"}, key="a1")
        print("attempt", attempt + 1, "->", issue["id"], "created" if created else "already there")
    print(service.set_status("ada", "website", issue["id"], "doing", version=1))
    try:
        service.set_status("ada", "website", issue["id"], "open", version=1)
    except IssueError as exc:
        print(type(exc).__name__, exc)
    for number in range(4):
        service.create("ada", "website", {"title": f"Issue {number}"})
    page = service.list("bob", "website", limit=2)
    while True:
        print([i["id"] for i in page["issues"]], "next:", page["next"])
        if page["next"] is None:
            break
        page = service.list("bob", "website", limit=2, cursor=page["next"])
