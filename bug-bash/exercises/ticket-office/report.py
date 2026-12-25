def sales(db):
    """For every show: its title, the tickets sold, and the money for extras in cents."""
    rows = db.execute("""
        SELECT shows.title, COALESCE(SUM(orders.tickets), 0) AS tickets, COALESCE(SUM(extras.price), 0) AS extras
        FROM shows
        LEFT JOIN orders ON orders.show_id = shows.id AND orders.state = 'paid'
        LEFT JOIN extras ON extras.order_id = orders.id
        GROUP BY shows.id
        ORDER BY shows.title
    """)
    return [tuple(row) for row in rows]
