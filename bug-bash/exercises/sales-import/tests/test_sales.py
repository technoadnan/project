import pytest

from reader import BadLine, parse_sale, read_sales
from summary import by_product, summarize

CATALOG = {"cup": 900, "pen": 120}


def read(*lines):
    """The sales in these lines, and the problems."""
    problems = []
    return list(read_sales(lines, CATALOG, problems)), problems


def test_price_on_the_line():
    assert parse_sale("pen; 3; 100", CATALOG) == {"product": "pen", "pieces": 3, "price": 100}


def test_price_from_the_catalog():
    assert parse_sale("cup;1;", CATALOG)["price"] == 900


def test_free_pen():
    assert parse_sale("pen; 1; 0", CATALOG)["price"] == 0


@pytest.mark.parametrize("line", ["pen; 3", "pen; three; 120", "pen; 0; 120", "pen; 1; -5", "scarf; 1;"])
def test_bad_lines(line):
    with pytest.raises(BadLine):
        parse_sale(line, CATALOG)


def test_import_goes_on_after_a_bad_line():
    sales, _ = read("pen;3;120", "cup;two;900", "", "cup;1;")
    assert [sale["product"] for sale in sales] == ["pen", "cup"]


def test_bad_lines_are_listed():
    _, problems = read("pen;3;120", "cup;two;900", "", "pen;1")
    assert problems == [(2, "'two' is no number of pieces"), (4, "3 columns expected, but there are 2")]


def test_summary_of_a_list():
    sales, _ = read("pen;3;120", "cup;1;")
    assert summarize(sales) == {"sales": 2, "pieces": 4, "revenue": 1260}


def test_summary_while_reading():
    sales = read_sales(["pen;3;120", "cup;1;"], CATALOG, [])
    assert summarize(sales) == {"sales": 2, "pieces": 4, "revenue": 1260}


def test_by_product():
    sales = read_sales(["pen;3;120", "cup;1;", "pen;5;"], CATALOG, [])
    assert by_product(sales) == [("pen", 960), ("cup", 900)]
