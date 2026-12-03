import pytest

from maze import parse
from solver import shortest_route


def test_parse_finds_start_and_goal():
    grid, start, goal = parse("#####\n#@.*#\n#####")
    assert (start, goal) == ((1, 1), (1, 3))
    with pytest.raises(ValueError):
        parse("#..#")


def test_straight_corridor():
    assert shortest_route("@...*") == 4


def test_walls_block_the_way():
    assert shortest_route("@#*") is None


def test_door_without_key_is_closed():
    assert shortest_route("@.A.*") is None


def test_takes_the_shortest_of_two_routes():
    floor = """
@......
.#####.
*......
"""
    # Two steps straight down; the long way round is 14.
    steps = shortest_route(floor)
    assert steps == 2


def test_fetch_key_and_walk_back():
    # The key is behind the dock, so the robot has to retrace its steps.
    steps = shortest_route("a.@A.*")
    assert steps == 7


def test_keys_are_not_shared_between_routes():
    # Key b is up a short dead end to the right of the dock. Door B is
    # three steps down. A robot that never fetched b can't use the door:
    # it takes the open route over the top (13 steps), which is as short
    # as fetching b and coming back (2 + 2 + 9).
    floor = """
#########
#.......#
#.#####.#
#@.b###.#
#.#####.#
#.#####.#
#B.....*#
#########
"""
    steps = shortest_route(floor)
    assert steps == 13


def test_rows_of_different_lengths():
    # Floor plans aren't padded: rows can be different lengths.
    floor = """
@.
..
.....*
"""
    steps = shortest_route(floor)
    assert steps == 7
