"""Scratch file: poke at the gate with `python test_client.py`."""

from gate import Gate

if __name__ == "__main__":
    gate = Gate(["Spam", "buy now"], max_strikes=2)
    for text in ("Hello", "no spam here", "Buy\n now!", "Hello again"):
        print(f"{text!r:16} {gate.check('ada', text)}")
    print(gate.status("ada"))
    gate.unblock("ada")
    print(gate.status("ada"), gate.check("ada", "Hello again"))
