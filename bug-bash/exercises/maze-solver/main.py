from solver import shortest_route

FLOOR = """
#########
#@..#..*#
#.#.#.#A#
#a#.....#
#########
"""

if __name__ == "__main__":
    print("steps:", shortest_route(FLOOR))
