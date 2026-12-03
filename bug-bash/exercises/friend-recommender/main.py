from graph import SocialGraph
from recommend import mutual_friends, recommend


def demo():
    g = SocialGraph()
    for a, b in [("ana", "bo"), ("ana", "cy"), ("bo", "dee"), ("cy", "dee"), ("cy", "eli")]:
        g.add_friendship(a, b)
    for name in recommend(g, "ana"):
        print(name, "-", len(mutual_friends(g, "ana", name)), "mutual")


if __name__ == "__main__":
    demo()
