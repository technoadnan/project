from graph import SocialGraph
from recommend import recommend


def test_ties():
    """The count decides first, and the alphabet only after it"""
    graph = SocialGraph()
    for pair in (("me", "x"), ("me", "y"), ("x", "zoe"), ("y", "zoe"), ("x", "dan"), ("x", "amy"), ("y", "bob"), ("x", "eve")):
        graph.add_friendship(*pair)
    assert recommend(graph, "me", limit=4) == ["zoe", "amy", "bob", "dan"]


def test_either_way():
    """A block counts from both sides, and only between these two users"""
    graph = SocialGraph()
    graph.block("cy", "ana")
    assert graph.is_blocked("ana", "cy") and graph.is_blocked("cy", "ana")
    assert not graph.is_blocked("ana", "bo")
