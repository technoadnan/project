import pytest

from catalog import parse_catalog
from planner import plan


def test_earlier_term():
    """A chain of courses takes one term for each of them"""
    chain = {"A": {"credits": 1, "prereqs": []}, "B": {"credits": 1, "prereqs": ["A"]}, "C": {"credits": 1, "prereqs": ["B"]}}
    assert plan(chain, 10) == [["A"], ["B"], ["C"]]


def test_full_term():
    """One course may fill a whole term, but not more than that"""
    assert plan({"THESIS": {"credits": 9, "prereqs": []}}, 9) == [["THESIS"]]
    with pytest.raises(ValueError):
        plan({"THESIS": {"credits": 10, "prereqs": []}}, 9)


def test_spaces():
    """Any number of spaces may stand around a prerequisite"""
    assert parse_catalog("C | 3 | A ,  B")["C"]["prereqs"] == ["A", "B"]
