import pytest

from graph import SocialGraph
from recommend import candidates, recommend


def build(pairs):
    g = SocialGraph()
    for a, b in pairs:
        g.add_friendship(a, b)
    return g


def test_friendship_is_two_way():
    g = build([("ana", "bo")])
    assert "ana" in g.friends["bo"]
    with pytest.raises(ValueError):
        g.add_friendship("ana", "ana")


def test_suggests_friends_of_friends_only():
    g = build([("ana", "bo"), ("bo", "cy"), ("cy", "dee")])
    found = candidates(g, "ana")
    assert found == {"cy"}


def test_most_mutual_friends_first():
    g = build([("ana", "bo"), ("ana", "cy"), ("bo", "dee"), ("cy", "dee"), ("bo", "eli")])
    result = recommend(g, "ana")
    assert result[0] == "dee"


def test_limit():
    g = build([("ana", "hub")] + [("hub", f"user{i}") for i in range(10)])
    result = recommend(g, "ana", limit=4)
    assert len(result) == 4


def test_ties_broken_alphabetically():
    g = build([("ana", "bo"), ("bo", "zed"), ("bo", "cy"), ("bo", "max")])
    result = recommend(g, "ana")
    assert result == ["cy", "max", "zed"]


def test_user_you_blocked_is_hidden():
    g = build([("ana", "bo"), ("bo", "cy")])
    g.block("ana", "cy")
    result = recommend(g, "ana")
    assert result == []


def test_user_who_blocked_you_is_hidden():
    g = build([("ana", "bo"), ("bo", "cy")])
    g.block("cy", "ana")
    result = recommend(g, "ana")
    assert result == []
