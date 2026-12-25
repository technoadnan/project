from maze import open_neighbors
from solver import shortest_route


def test_breadth_first():
    """In an open room the route is as long as the distance"""
    for row, col in ((0, 2), (2, 0), (2, 4), (4, 2), (4, 4)):
        room = [["."] * 5 for _ in range(5)]
        room[2][2], room[row][col] = "@", "*"
        assert shortest_route("\n".join("".join(line) for line in room)) == abs(row - 2) + abs(col - 2)


def test_with_keys():
    """The robot can come back a second time with a second key"""
    assert shortest_route("b.a.@.AB*") == 12


def test_ragged():
    """Every row has its own length, shorter or longer than the first one"""
    assert sorted(open_neighbors(["....", ".", "..."], 0, 2)) == [(0, 1), (0, 3)]
    assert sorted(open_neighbors([".", "..."], 1, 1)) == [(1, 0), (1, 2)]
