from game import Game


def show(board):
    for row in reversed(board.grid):
        print(" ".join(cell or "." for cell in row))
    print(" ".join(str(c) for c in range(board.cols)))


def play():
    game = Game()
    while game.winner is None and not game.is_draw():
        show(game.board)
        cmd = input(f"{game.current} column (u = undo)> ").strip()
        try:
            game.take_back() if cmd == "u" else game.play(int(cmd))
        except ValueError as err:
            print(err)
    show(game.board)
    print(f"{game.winner} wins!" if game.winner else "Draw.")


if __name__ == "__main__":
    play()
