from billing import LOST_TICKET, receipt


def exit_gate():
    entry = input("ticket time (blank if lost)> ").strip()
    if not entry:
        print(f"Lost ticket: ${LOST_TICKET}")
        return
    print(receipt(entry, input("exit time> ").strip()))


if __name__ == "__main__":
    exit_gate()
