from service import ReminderService


def gateway(name):
    def deliver(address, text):
        print(f"  {name:5} to {address}: {text}")
    return deliver


if __name__ == "__main__":
    service = ReminderService({name: gateway(name) for name in ("mail", "sms", "push")})
    service.remind("k1", 540, "sms", "Ana", "Dentist at 10")
    service.remind("k2", 540, "mail", "Bo", "Team meeting at 10")
    service.remind("k3", 545, "push", "Cy", "Your train leaves at 9:40")
    service.remind("k3", 545, "push", "Cy", "Your train leaves at 9:40")  # no answer, so once more
    for now in (535, 540, 545, 550):
        print(f"{now // 60}:{now % 60:02}")
        service.tick(now)
