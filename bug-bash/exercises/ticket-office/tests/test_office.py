import pytest

from db import add_show, connect, seats_left
from office import NotFound, SoldOut, buy, refund
from report import sales


@pytest.fixture
def db():
    """A database with one show: number 1, with 5 seats at 20 euros."""
    db = connect()
    add_show(db, "Magic Show", 2000, 5)
    return db


def cash(amount):
    """The customer pays, and nothing goes wrong."""


def test_buy(db):
    payments = []
    buy(db, "ana", 1, 2, payments.append, extras=["programme"])
    assert payments == [4500]
    assert seats_left(db, 1) == 3


def test_sold_out(db):
    payments = []
    with pytest.raises(SoldOut):
        buy(db, "ana", 1, 6, payments.append)
    assert payments == []


def test_card_is_refused(db):
    def pay(amount):
        raise RuntimeError("card refused")
    with pytest.raises(RuntimeError):
        buy(db, "ana", 1, 2, pay)
    assert seats_left(db, 1) == 5
    assert sales(db) == [("Magic Show", 0, 0)]


def test_two_customers_want_the_last_seats(db):
    told = []

    def ana_pays(amount):
        # Ana looks for her card. In the meantime, Bo wants the same seats.
        try:
            buy(db, "bo", 1, 5, cash)
        except SoldOut:
            told.append("sold out")

    buy(db, "ana", 1, 5, ana_pays)
    assert seats_left(db, 1) == 0
    assert told == ["sold out"]


def test_refund(db):
    order = buy(db, "ana", 1, 2, cash)
    assert refund(db, "ana", order) == 4000
    assert seats_left(db, 1) == 5
    with pytest.raises(NotFound):
        refund(db, "ana", order)


def test_refund_for_somebody_else(db):
    order = buy(db, "ana", 1, 2, cash)
    with pytest.raises(NotFound):
        refund(db, "bo", order)
    assert seats_left(db, 1) == 3


def test_sales(db):
    add_show(db, "Jazz", 3000, 100)
    buy(db, "ana", 1, 2, cash, extras=["programme"])
    buy(db, "bo", 1, 1, cash)
    refund(db, "cy", buy(db, "cy", 1, 1, cash))
    assert sales(db) == [("Jazz", 0, 0), ("Magic Show", 3, 500)]


def test_sales_with_two_extras(db):
    buy(db, "ana", 1, 2, cash, extras=["programme", "coat check"])
    assert sales(db) == [("Magic Show", 2, 700)]
