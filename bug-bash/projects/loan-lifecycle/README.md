# Loan service

`loans.py` keeps loans and balances in memory. All amounts are whole cents.

```python
service = LoanService({"ada": 500, "bob": 1000})
loan = service.create_loan("ada", 300)     # pending
service.fund(loan["id"], "bob")            # active: bob 700, ada 800
service.repay(loan["id"], 300)             # repaid: bob 1000, ada 500
```

A loan is a dict: `id`, `borrower`, `lender` (`None` while pending), `amount`, `repaid`, `status`, `payments`.

## Rules

**In general**

- An amount is a whole number of cents, at least 1. `True`, `10.5` and `"10"` are invalid: `InvalidAmount`.
- Only a user with an account can borrow, lend or ask for a balance: `UnknownUser`. An unknown loan raises `LoanNotFound`.
- The sum of all balances never changes. Money only moves.
- A call that raises changes nothing: every check comes before the first change.
- Checking and moving money is one atomic step, for funding and for repaying. Many requests arrive at once.
- Every loan the service returns is a copy, the list of payments included.
- Every service has its own loans. Two services share nothing.

**`create_loan(borrower, amount)`** returns a pending loan. Ids count 1, 2, 3.

**`get_loan(loan_id)`** returns one loan.

**`loans_of(user)`** returns a user's loans: the ones they borrowed and the ones they funded, oldest first.

**`fund(loan_id, lender)`** moves the full amount from the lender to the borrower and makes the loan active.

- Only a pending loan can be funded: `WrongState`.
- Nobody can fund their own loan: `NotAllowed`.
- The lender needs the money: `InsufficientFunds`. A balance that is exactly enough is enough.

**`repay(loan_id, amount)`** moves money from the borrower back to the lender.

- Only an active loan can be repaid: `WrongState`.
- Nobody can pay back more than is still owed: `InvalidAmount`, and no money moves.
- A loan is repaid as soon as all payments together reach the amount.

**`balance(user)`** returns a user's balance.

## Files

| file | |
| --- | --- |
| `loans.py` | the service, with bugs |
| `issues.md` | what users reported |
| `server.py` | the HTTP API in front of it (locked) |
| `test_loans.py` | the public tests (locked) |
| `test_client.py` | a scratch script, change it freely |
