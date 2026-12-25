def by_product(sales):
    """What each product has brought in, as (product, cents), the best one first."""
    revenue = {}
    for sale in sales:
        product = sale["product"]
        revenue[product] = revenue.get(product, 0) + sale["pieces"] * sale["price"]
    return sorted(revenue.items(), key=lambda pair: (-pair[1], pair[0]))


def summarize(sales):
    """The number of sales, the pieces, and the revenue in cents."""
    return {
        "sales": sum(1 for _ in sales),
        "pieces": sum(sale["pieces"] for sale in sales),
        "revenue": sum(sale["pieces"] * sale["price"] for sale in sales),
    }
