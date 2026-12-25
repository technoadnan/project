---
id: rollout-plan
lesson: 31
title: Plan a rolling update
level: hard
kind: py
mins: 30
summary: Simulate how Kubernetes replaces pods under maxSurge and maxUnavailable, and prove the limits hold.
---
A rolling update replaces old pods with new ones a few at a time. Two knobs control it:

- **maxSurge**: how many pods **above** the desired count may exist during the update (more capacity, more cost)
- **maxUnavailable**: how many **below** the desired count may be serving (cheaper, less capacity)

Both accept a number or a percentage of `replicas`.

**1.** `resolve(value, replicas, round_up) -> int`: an `int` is returned as is; `"25%"` is that share of `replicas`, rounded **up** for surge and **down** for unavailable (like Kubernetes). Anything else, or a negative value → `ValueError`.

**2.** `plan_rollout(replicas, max_surge, max_unavailable) -> list[tuple[old, new]]`, the states the deployment goes through, assuming new pods are ready the moment they start:

- Resolve both values. If both come out `0`, use `max_unavailable = 1` (Kubernetes does this so the rollout can move).
- Start at `(replicas, 0)`. Repeat until `(0, replicas)`:
  1. **Scale up**: raise `new` as far as `old + new <= replicas + surge` allows, but not above `replicas`.
  2. **Scale down**: lower `old` as far as `old + new >= replicas - unavailable` allows.
- Record a state each time it changes. `replicas < 1` → `ValueError`.

## Hints
- Scale up: `new = min(replicas, replicas + surge - old)`.
- Scale down: `old = max(0, min(old, replicas - unavailable - new))`.
- Only append when the tuple differs from the last one.
- `math.ceil` and `math.floor` on `replicas * pct / 100`.

## Starter
```python
import math


def resolve(value, replicas: int, round_up: bool) -> int:
    raise NotImplementedError


def plan_rollout(replicas: int, max_surge="25%", max_unavailable="25%") -> list[tuple[int, int]]:
    return [(replicas, 0), (0, replicas)]  # delete everything, start everything: downtime
```

## Solution
```python
import math


def resolve(value, replicas: int, round_up: bool) -> int:
    if isinstance(value, bool):
        raise ValueError("Use a number or a percentage")
    if isinstance(value, int):
        if value < 0:
            raise ValueError("Can't be negative")
        return value
    if isinstance(value, str) and value.endswith("%"):
        try:
            pct = float(value[:-1])
        except ValueError:
            raise ValueError(f"Bad percentage: {value!r}") from None
        if pct < 0:
            raise ValueError("Can't be negative")
        exact = replicas * pct / 100
        return math.ceil(exact) if round_up else math.floor(exact)
    raise ValueError(f"Expected an int or a percentage like '25%', got {value!r}")


def plan_rollout(replicas: int, max_surge="25%", max_unavailable="25%") -> list[tuple[int, int]]:
    if replicas < 1:
        raise ValueError("replicas must be at least 1")
    surge = resolve(max_surge, replicas, round_up=True)
    unavailable = resolve(max_unavailable, replicas, round_up=False)
    if surge == 0 and unavailable == 0:
        unavailable = 1

    old, new = replicas, 0
    states = [(old, new)]
    while (old, new) != (0, replicas):
        new = min(replicas, replicas + surge - old)
        if (old, new) != states[-1]:
            states.append((old, new))
        old = max(0, min(old, replicas - unavailable - new))
        if (old, new) != states[-1]:
            states.append((old, new))
    return states
```

## Checks
```python
def check_invariants(states, replicas, surge, unavailable):
    assert states[0] == (replicas, 0), f"Start at ({replicas}, 0), got {states[0]}"
    assert states[-1] == (0, replicas), f"End at (0, {replicas}), got {states[-1]}"
    for a, b in zip(states, states[1:]):
        assert a != b, f"Each recorded state should differ from the last, found {a} twice"
    for old, new in states:
        assert old + new <= replicas + surge, f"State {(old, new)} has {old + new} pods, over replicas + maxSurge = {replicas + surge}"
        assert old + new >= replicas - unavailable, f"State {(old, new)} serves {old + new}, under replicas - maxUnavailable = {replicas - unavailable}"
        assert 0 <= new <= replicas and old >= 0, f"Impossible state {(old, new)}"


def test_resolve(m):
    """Numbers and percentages resolve like Kubernetes"""
    assert m.resolve(2, 10, True) == 2
    assert m.resolve("25%", 10, round_up=True) == 3, "25% of 10 rounds up to 3 for surge"
    assert m.resolve("25%", 10, round_up=False) == 2, "25% of 10 rounds down to 2 for unavailable"
    assert m.resolve("0%", 10, True) == 0 and m.resolve("100%", 4, False) == 4
    for bad in ("25", "abc%", -1, None, 1.5):
        raises(ValueError, m.resolve, bad, 10, True)


def test_surge_only(m):
    """maxSurge=1, maxUnavailable=0: one extra pod at a time, never below capacity"""
    states = m.plan_rollout(4, 1, 0)
    assert states == [(4, 0), (4, 1), (3, 1), (3, 2), (2, 2), (2, 3), (1, 3), (1, 4), (0, 4)], f"Got {states}"


def test_unavailable_only(m):
    """maxSurge=0, maxUnavailable=1: never above capacity"""
    states = m.plan_rollout(3, 0, 1)
    check_invariants(states, 3, 0, 1)
    assert states == [(3, 0), (2, 0), (2, 1), (1, 1), (1, 2), (0, 2), (0, 3)], f"Got {states}"


def test_extremes(m):
    """Full surge is blue/green; full unavailability is recreate"""
    assert m.plan_rollout(4, "100%", 0) == [(4, 0), (4, 4), (0, 4)], "100% surge starts all new pods, then removes all old ones"
    assert m.plan_rollout(4, 0, "100%") == [(4, 0), (0, 0), (0, 4)], "100% unavailable stops everything first (downtime)"


def test_defaults_hold(m):
    """The 25%/25% default keeps its limits for many sizes"""
    for replicas in (1, 2, 3, 5, 8, 10, 17, 40):
        surge = m.resolve("25%", replicas, True)
        unavailable = m.resolve("25%", replicas, False)
        if surge == 0 and unavailable == 0:
            unavailable = 1
        check_invariants(m.plan_rollout(replicas), replicas, surge, unavailable)


def test_both_zero(m):
    """Both zero falls back to maxUnavailable=1; bad replicas rejected"""
    assert m.plan_rollout(2, 0, 0) == [(2, 0), (1, 0), (1, 1), (0, 1), (0, 2)], f"Got {m.plan_rollout(2, 0, 0)}"
    raises(ValueError, m.plan_rollout, 0)
```

## Takeaway
`maxSurge: 25%, maxUnavailable: 25%` is the Kubernetes default. Services that can't lose capacity use `maxUnavailable: 0`; services that can't afford extra pods (big GPUs, licenses) use `maxSurge: 0`. Real rollouts also wait for each new pod's **readiness probe** before continuing, which is why the previous exercise matters.
