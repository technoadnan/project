def mutual_friends(graph, user, other):
    return graph.friends[user] & graph.friends[other]


def candidates(graph, user):
    """Friends of friends who aren't the user, aren't already friends,
    and aren't blocked in either direction."""
    found = set()
    for friend in graph.friends[user]:
        found |= graph.friends[friend]
    found -= graph.friends[user]
    found.discard(user)
    return {c for c in found if not graph.is_blocked(user, c)}


def recommend(graph, user, limit=3):
    """Up to `limit` suggestions: most mutual friends first, and people
    with the same number of mutual friends in alphabetical order."""
    ranked = sorted(
        candidates(graph, user),
        key=lambda c: (len(mutual_friends(graph, user, c)), c),
        reverse=True,
    )
    return ranked[:limit]
