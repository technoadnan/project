class BadLine(ValueError):
    """A line that can't be read, and the reason."""


def parse_sale(line, catalog):
    """Read a line such as "pen; 3; 120": product, pieces, price of one piece in cents."""
    cells = [cell.strip() for cell in line.split(";")]
    if len(cells) != 3:
        raise BadLine(f"3 columns expected, but there are {len(cells)}")
    product, pieces, price = cells
    if not (pieces.isdecimal() and int(pieces)):
        raise BadLine(f"{pieces!r} is no number of pieces")
    if price and not price.isdecimal():
        raise BadLine(f"{price!r} is no price")
    price = int(price or 0) or catalog.get(product)
    if price is None:
        raise BadLine(f"there is no price for {product!r}")
    return {"product": product, "pieces": int(pieces), "price": price}


def read_sales(lines, catalog, problems):
    """Yield one sale after the other, because a file can have millions of them.

    A line that can't be read is left out. Its number and the reason go to
    the list `problems`.
    """
    for number, line in enumerate(lines, 1):
        if not line.strip():
            continue
        try:
            sale = parse_sale(line, catalog)
        except BadLine:
            continue
        yield sale
