import pytest

from channels import shorten
from scheduler import Scheduler
from service import ReminderService, UnknownChannel


@pytest.fixture
def sent():
    """What has gone out: (channel, address, text)."""
    return []


def make_service(sent, *channels):
    def gateway(name):
        return lambda address, text: sent.append((name, address, text))
    return ReminderService({name: gateway(name) for name in channels})


def test_shorten():
    assert shorten("Dentist at 10", 160) == "Dentist at 10"
    assert shorten("Dentist at 10", 10) == "Dentist a…"
    assert shorten("Dentist at 10", None) == "Dentist at 10"


def test_one_reminder(sent):
    service = make_service(sent, "sms")
    assert service.remind("k1", 540, "sms", "ana", "Dentist at 10")
    service.tick(539)
    assert sent == []
    service.tick(540)
    service.tick(541)
    assert sent == [("sms", "ana", "Dentist at 10")]


def test_unknown_channel(sent):
    with pytest.raises(UnknownChannel):
        make_service(sent, "sms").remind("k1", 540, "fax", "ana", "Dentist at 10")


def test_each_channel_gets_its_own_messages(sent):
    service = make_service(sent, "mail", "sms")
    service.remind("k1", 540, "mail", "ana", "Dentist at 10")
    service.tick(540)
    assert sent == [("mail", "ana", "Dentist at 10")]


def test_jobs_run_in_the_order_of_their_time():
    ran, scheduler = [], Scheduler()
    for time in (30, 10, 20):
        scheduler.at(time, lambda time=time: ran.append(time))
    for now in (10, 20, 30):
        assert scheduler.run_due(now) == 1
    assert ran == [10, 20, 30]


def test_two_jobs_at_the_same_time():
    ran, scheduler = [], Scheduler()
    scheduler.at(540, lambda: ran.append("ana"))
    scheduler.at(540, lambda: ran.append("bo"))
    scheduler.run_due(540)
    assert ran == ["ana", "bo"]


def test_the_same_request_again(sent):
    service = make_service(sent, "sms")
    assert service.remind("k1", 540, "sms", "ana", "Dentist at 10")
    repeated = service.remind("k1", 540, "sms", "ana", "Dentist at 10")
    service.tick(540)
    service.tick(541)
    assert sent == [("sms", "ana", "Dentist at 10")]
    assert not repeated


def test_two_requests_with_the_same_text(sent):
    service = make_service(sent, "sms")
    assert service.remind("k1", 540, "sms", "ana", "Take your medicine")
    assert service.remind("k2", 1260, "sms", "ana", "Take your medicine")
