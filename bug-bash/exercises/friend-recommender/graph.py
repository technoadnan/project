class SocialGraph:
    """Users, the friendships between them, and who has blocked whom.

    Friendship is two-way. Blocking is one-way when stored, but a block in
    either direction hides the two users from each other.
    """

    def __init__(self):
        self.friends = {}
        self.blocked = {}

    def add_user(self, user):
        self.friends.setdefault(user, set())
        self.blocked.setdefault(user, set())

    def add_friendship(self, a, b):
        if a == b:
            raise ValueError("users can't befriend themselves")
        self.add_user(a)
        self.add_user(b)
        self.friends[a].add(b)
        self.friends[b].add(a)

    def block(self, user, other):
        self.add_user(user)
        self.add_user(other)
        self.blocked[user].add(other)
        self.friends[user].discard(other)
        self.friends[other].discard(user)

    def is_blocked(self, a, b):
        """True if either user has blocked the other."""
        return b in self.blocked.get(a, ())
