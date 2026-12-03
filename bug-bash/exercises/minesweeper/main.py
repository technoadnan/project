import random

from board import Board
from game import has_won, reveal, toggle_flag


def new_board(rows=8, cols=8, mines=10):
    cells = [(r, c) for r in range(rows) for c in range(cols)]
    return Board(rows, cols, random.sample(cells, mines))


def play():
    board = new_board()
    while not board.exploded and not has_won(board):
        print(board.render())
        cmd, r, c = input("r|f row col> ").split()
        (reveal if cmd == "r" else toggle_flag)(board, int(r), int(c))
    print(board.render())
    print("Boom!" if board.exploded else "Cleared!")


if __name__ == "__main__":
    play()
