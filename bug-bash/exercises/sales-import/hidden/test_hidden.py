from reader import parse_sale, read_sales
from summary import summarize


def test_zero_price():
    """0 is a price, on the line and in the catalog"""
    catalog = {"cup": 900, "sticker": 0}
    prices = [parse_sale(line, catalog)["price"] for line in ("cup;1;0", "cup;1;00", "sticker;1;", "scarf;2;0", "cup;1;")]
    assert prices == [0, 0, 0, 0, 900]


def test_reported():
    """Every line that can't be read is listed, with its number and the reason"""
    problems = []
    sales = list(read_sales(["", "a;1;5;x", "b;1;", "  ", "c;1;5", "d;0;5", "e;1;x"], {}, problems))
    assert [sale["product"] for sale in sales] == ["c"]
    assert problems == [(2, "3 columns expected, but there are 4"), (3, "there is no price for 'b'"),
                        (6, "'0' is no number of pieces"), (7, "'x' is no price")]


def test_any_sales():
    """Whatever can be looped over is fine, and it can also be empty"""
    sales = [{"product": "a", "pieces": 2, "price": 5}, {"product": "b", "pieces": 1, "price": 0}, {"product": "a", "pieces": 4, "price": 3}]
    assert summarize(iter(sales)) == summarize(sales) == {"sales": 3, "pieces": 7, "revenue": 22}
    assert summarize(iter([])) == {"sales": 0, "pieces": 0, "revenue": 0}
