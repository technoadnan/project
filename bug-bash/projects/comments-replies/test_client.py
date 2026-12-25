"""Scratch file: poke at the service with `python test_client.py`."""

from comments import CommentService

if __name__ == "__main__":
    service = CommentService(clock=lambda: 0.0)
    first = service.add_comment("p1", "ada", "Does this scale?")
    service.add_reply(first["id"], "bob", "Try it and see.")
    service.add_comment("p1", "cy", "Measure first.")
    for comment in service.get_thread("p1"):
        print(comment["id"], comment["author"], "-", comment["text"])
        for reply in comment["replies"]:
            print("   ", reply["id"], reply["author"], "-", reply["text"])
