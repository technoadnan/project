import pytest

from channels import make_senders
from scheduler import Scheduler
from service import ReminderService, UnknownChannel


def test_own_channel():
    """Three channels, each with its own way out and its own limit"""
    sent = []
    names = ("push", "mail", "sms")
    senders = make_senders({name: (lambda address, text, name=name: sent.append((name, len(text)))) for name in names})
    for name in names:
        senders[name]("ana", "x" * 200)
    assert sent == [("push", 80), ("mail", 200), ("sms", 160)]


def test_all_due():
    """Many jobs are due at once, and one that isn't stays"""
    ran, scheduler = [], Scheduler()
    for time in (50, 10, 40, 20, 30, 99):
        scheduler.at(time, lambda time=time: ran.append(time))
    assert scheduler.run_due(60) == 5
    assert ran == [10, 20, 30, 40, 50]
    assert scheduler.run_due(98) == 0 and scheduler.run_due(99) == 1


def test_once_per_key():
    """A key counts from the moment the request is accepted"""
    sent = []
    service = ReminderService({"sms": lambda address, text: sent.append(text)})
    with pytest.raises(UnknownChannel):
        service.remind("k1", 5, "fax", "ana", "Hi")
    assert service.remind("k1", 5, "sms", "ana", "Hi")
    assert not service.remind("k1", 5, "sms", "ana", "Hi")
    service.tick(5)
    assert not service.remind("k1", 5, "sms", "ana", "Hi")
    service.tick(6)
    assert sent == ["Hi"]
