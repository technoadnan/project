"""Scratch file: poke at the service with `python test_client.py`."""

from loans import LoanError, LoanService

USERS = {"ada": 500, "bob": 1000, "cy": 1000}


def show(service, note):
    balances = {user: service.balance(user) for user in USERS}
    print(f"{note:28} {balances}  total {sum(balances.values())}")


if __name__ == "__main__":
    service = LoanService(USERS)
    loan = service.create_loan("ada", 300)
    show(service, "asked for 300")
    service.fund(loan["id"], "bob")
    show(service, "bob funded it")
    service.repay(loan["id"], 200)
    show(service, "paid back 200")
    try:
        service.repay(loan["id"], 150)
    except LoanError as exc:
        print("refused:", exc)
    show(service, "tried to pay back 150")
    print(service.get_loan(loan["id"]))
