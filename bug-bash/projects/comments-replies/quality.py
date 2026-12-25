def check(q):
    add, reply, read = (q.fn(f"CommentService.{n}") for n in ("add_comment", "add_reply", "get_thread"))
    q.rule("clean" in q.calls(add) and "clean" in q.calls(reply),
           good="Both ways of adding text go through `clean`, so the input rules live in one place.",
           bad="`add_comment` and `add_reply` don't both use `clean`, so the input rules can drift apart.", cost=2)
    q.rule(q.locks(add) and q.locks(reply),
           good="One lock guards the ids and the stored entries, and `with` always releases it.",
           bad="Adding a comment or a reply doesn't hold a lock with `with`.", cost=2)
    q.rule("sorted" not in q.calls(read) and ".sort" not in q.calls(read),
           bad="`get_thread` sorts on every read. Keep the entries in creation order instead.", cost=1)
    q.rule(".values" not in q.calls(read),
           good="`get_thread` goes straight to the comments of one post instead of scanning all of them.",
           bad="`get_thread` scans the comments of every post. Keep a list per post.", cost=2, minutes=10)
