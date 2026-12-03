import pytest

from catalog import check_catalog, parse_catalog
from planner import plan


def course(credits, *prereqs):
    return {"credits": credits, "prereqs": list(prereqs)}


def test_parse_catalog():
    catalog = parse_catalog("# comment\nCS101 | 4 |\n\nCS201 | 3 | CS101\n")
    assert catalog == {"CS101": course(4), "CS201": course(3, "CS101")}


def test_unknown_prerequisite():
    with pytest.raises(ValueError):
        check_catalog({"CS201": course(3, "CS999")})


def test_cycle_is_rejected():
    with pytest.raises(ValueError):
        plan({"A": course(3, "B"), "B": course(3, "A")}, 12)


def test_shared_prerequisite_is_fine():
    catalog = {"M": course(3), "P": course(3, "M"), "Q": course(3, "M"), "R": course(3, "P", "Q")}
    check_catalog(catalog)


def test_independent_courses_share_a_term():
    terms = plan({"ART": course(2), "BIO": course(3), "CHEM": course(3)}, 10)
    assert terms == [["ART", "BIO", "CHEM"]]


def test_prerequisite_must_be_in_an_earlier_term():
    terms = plan({"CS101": course(3), "CS201": course(3, "CS101")}, 12)
    assert terms == [["CS101"], ["CS201"]]


def test_term_can_be_filled_to_the_limit():
    terms = plan({"ART": course(3), "BIO": course(3), "CHEM": course(3)}, 6)
    assert terms == [["ART", "BIO"], ["CHEM"]]


def test_several_prerequisites_from_a_file():
    catalog = parse_catalog("CS101 | 3 |\nMATH101 | 3 |\nCS220 | 3 | CS101, MATH101\n")
    terms = plan(catalog, 9)
    assert terms == [["CS101", "MATH101"], ["CS220"]]


def test_course_too_big_for_any_term():
    with pytest.raises(ValueError):
        plan({"THESIS": course(12)}, 9)
