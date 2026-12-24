"""Turns a snapshot into the page. Locked: the grader uses its own copy."""


def money(cents):
    return f"{cents // 100:,}.{cents % 100:02}"


def render(snapshot):
    """The page as plain text."""
    rows = ["PRODUCTS"]
    for product in snapshot["products"]:
        badge = f"  ({product['in_cart']} in cart)" if product["in_cart"] else ""
        rows.append(f"  {product['name']:<14}{money(product['price_cents']):>10}  {' '.join(product['sizes'])}{badge}")
    rows += ["", f"CART ({snapshot['pieces']})"]
    for line in snapshot["lines"]:
        rows.append(f"  {line['quantity']:>2} x {line['name']}, {line['size']:<12}{money(line['total_cents']):>12}")
    rows.append(f"  total {money(snapshot['total_cents'])}")
    return "\n".join(rows)
