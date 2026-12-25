name = "Doubled by a join"
idea = "A `JOIN` repeats a row for every match in the other table. If you add up afterwards, it counts several times."
clues = [
    "Totals are too high, but not for everybody.",
    "It began when one more table was joined.",
    "Somebody has added a `DISTINCT`, and now other totals are wrong.",
]
test = "Give one row two matches in the other table, then add up."
tags = ["SQL", "database"]
rules = ["sales-reporting:counts_once"]

example = dict(
    file="shipping.py",
    story="An order has a price for shipping and one or more items. `shipping` adds up the shipping of all orders that have items.",
    code=r'''
import sqlite3


def database(orders, items):
    db = sqlite3.connect(":memory:")
    db.execute("CREATE TABLE orders (id, shipping)")
    db.execute("CREATE TABLE items (order_id, name)")
    db.executemany("INSERT INTO orders VALUES (?, ?)", orders)
    db.executemany("INSERT INTO items VALUES (?, ?)", items)
    return db


def shipping(db):
    """The shipping of all orders that have items."""
    return db.execute("""
        SELECT SUM(shipping) FROM orders
        JOIN items ON order_id = orders.id
    """).fetchone()[0]
''',
    checks=['db = database([(1, 5), (2, 5)], [(1, "tea"), (2, "milk")])\nshipping(db) == 10',
            'db = database([(1, 5)], [(1, "tea"), (1, "milk")])\nshipping(db) == 5'],
    look="With one item per order it's right. An order with two items pays for shipping twice.",
    suspect=("The join gives one row for every item. The order's 5 is in each of these rows.", ["SELECT SUM(shipping) FROM orders", "JOIN items ON order_id = orders.id"]),
    test=("Look at the rows before they're added up.",
          ['db = database([(1, 5)], [(1, "tea"), (1, "milk")])\ndb.execute("SELECT id, shipping, name FROM orders JOIN items ON order_id = id").fetchall()']),
    fix=[("        JOIN items ON order_id = orders.id\n", "        WHERE id IN (SELECT order_id FROM items)\n")],
    why="The question is only if there are items, and `IN` answers it without repeating anything. `SUM(DISTINCT shipping)` would be wrong: two orders can both cost 5, as in the first check.",
)

problems = [
    dict(
        title="How many customers?", level="easy", file="customers.py",
        story="`customers` counts how many different people have ordered something.",
        code=r'''
import sqlite3


def database(people, orders):
    db = sqlite3.connect(":memory:")
    db.execute("CREATE TABLE people (id, name)")
    db.execute("CREATE TABLE orders (person_id, item)")
    db.executemany("INSERT INTO people VALUES (?, ?)", people)
    db.executemany("INSERT INTO orders VALUES (?, ?)", orders)
    return db


def customers(db):
    """How many people have ordered something."""
    return db.execute("""
        SELECT COUNT(*) FROM people
        JOIN orders ON person_id = people.id
    """).fetchone()[0]
''',
        checks=['db = database([(1, "Ana"), (2, "Ben")], [(1, "tea")])\ncustomers(db) == 1',
                'db = database([(1, "Ana"), (2, "Ben")], [(1, "tea"), (1, "milk")])\ncustomers(db) == 1',
                'db = database([(1, "Ana"), (2, "Ana")], [(1, "tea"), (2, "milk")])\ncustomers(db) == 2'],
        hint="After the join, there is one row for every order. What can you count that is there only once per person?",
        fix=[("COUNT(*)", "COUNT(DISTINCT people.id)")],
        why="For counting, `DISTINCT` is right if you use it on the id, because every person has one. The name wouldn't do: there can be two Anas.",
    ),
    dict(
        title="Likes and comments", level="medium", file="posts.py",
        story="`numbers` returns the likes and the comments of every post.",
        code=r'''
import sqlite3


def database(posts, likes, comments):
    db = sqlite3.connect(":memory:")
    for table, ids in (("posts", posts), ("likes", likes),
                       ("comments", comments)):
        db.execute(f"CREATE TABLE {table} (post)")
        db.executemany(f"INSERT INTO {table} VALUES (?)",
                       [(id,) for id in ids])
    return db


def numbers(db):
    """(post, likes, comments) for every post."""
    return db.execute("""
        SELECT posts.post, COUNT(likes.post), COUNT(comments.post)
        FROM posts
        LEFT JOIN likes ON likes.post = posts.post
        LEFT JOIN comments ON comments.post = posts.post
        GROUP BY posts.post ORDER BY posts.post
    """).fetchall()
''',
        checks=["db = database([1], [1, 1], [])\nnumbers(db) == [(1, 2, 0)]", "db = database([1], [1, 1], [1, 1, 1])\nnumbers(db) == [(1, 2, 3)]",
                "db = database([1, 2], [2], [1])\nnumbers(db) == [(1, 0, 1), (2, 1, 0)]"],
        hint="2 likes and 3 comments give 6. Which rows does the database build before it counts?",
        fix=[("        SELECT posts.post, COUNT(likes.post), COUNT(comments.post)\n        FROM posts\n        LEFT JOIN likes ON likes.post = posts.post\n"
              "        LEFT JOIN comments ON comments.post = posts.post\n        GROUP BY posts.post ORDER BY posts.post\n",
              "        SELECT post,\n            (SELECT COUNT(*) FROM likes WHERE post = posts.post),\n"
              "            (SELECT COUNT(*) FROM comments WHERE post = posts.post)\n        FROM posts ORDER BY post\n")],
        why="Two joins combine every like with every comment, and 2 times 3 is 6. Counting each table on its own keeps them apart.",
    ),
]
