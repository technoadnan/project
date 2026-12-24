"""Scratch file: draw a small timeline with `python test_client.py`."""

from stacks import events, runs

STACKS = [["main"], ["main", "load"], ["main", "load", "parse"], ["main", "save", "parse"], ["main", "save"], [], ["main"]]
SAMPLES = [{"time": time, "stack": stack} for time, stack in enumerate(STACKS, 1)]

if __name__ == "__main__":
    for event in events(SAMPLES):
        mark = "+" if event["kind"] == "start" else "-"
        print(f"{event['time']:3}  {'  ' * (event['depth'] - 1)}{mark}{event['name']}")
    print()
    for run in runs(SAMPLES):
        print(run)
