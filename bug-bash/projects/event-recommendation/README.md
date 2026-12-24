# Recommendations

`rules.py` has small rules for events. `recommender.py` uses them to pick events for a customer.

```python
campaign = {"tiers": [all_of(near_customer(), this_weekend(), under(5000)), near_customer()], "limit": 3, "fallback": this_weekend()}
recommend(campaign, customer, events, now)    # up to three events, the best first
```

An event and a customer look like this. Times are local and have no time zone.

```python
{"id": "e1", "title": "Night Bus", "city": "Oslo", "category": "concert", "starts": datetime(2027, 3, 6, 20, 0),
 "tickets": [{"price_cents": 4500, "left": 12}, {"price_cents": 9000, "left": 3}]}
{"id": "ada", "home_city": "Oslo", "shared_city": None}
```

## Rules

A rule is a function `rule(event, customer, now)` that returns `True` or `False`. Each of these functions makes one.

**`near_customer()`**: the event is in the city where the customer is.

- A customer who shares a location is there. The home city counts only without a shared one. (`city_of`)
- A rule remembers nothing. The same rule works for one customer after the other, and also when a customer shares another location
  later.

**`this_weekend()`**: the event starts on this weekend.

- The weekend is Saturday and Sunday, both from midnight to midnight. Monday at 00:00 doesn't belong to it.
- "This weekend" belongs to the week from Monday to Sunday. On a Sunday it is the weekend that is running, not the next one.

**`under(price_cents)`**: there is a ticket under this price.

- Only tickets that are left count. A sold-out cheap ticket helps nobody.
- Under means less than: a ticket for exactly the price isn't under it.

**`in_category(*names)`**: the event belongs to a category.

- With several names, an event of any of them matches.

**`all_of(*rules)`** and **`any_of(*rules)`**: all rules match, or at least one does. `None` between the rules is ignored, so a campaign
can leave a rule out. (`given`)

- A combined rule gives the same answer every time, however often it is used.

## `recommend(campaign, customer, events, now)`

A campaign has `tiers`, a list of rules, a `limit`, and a `fallback`, which is a rule or `None`.

- Events that have started already are never recommended.
- The matches of the first tier come first, then those of the second, and so on. Within a tier, the earliest event is first. At the
  same time, the smaller id is.
- An event appears once, in the first tier that it matches.
- `limit` is the most events in total, not per tier.
- The fallback is used when no tier has a match, and only then. The limit counts here too.

## Files

| file | |
| --- | --- |
| `rules.py` | the rules, with bugs |
| `recommender.py` | picks the events, with bugs |
| `campaigns.py` | the campaigns of this month (locked) |
| `data/` | some events and customers |
| `server.py` | an HTTP API for the shop (locked) |
| `test_events.py` | the public tests (locked) |
| `test_client.py` | shows recommendations for all customers, change it freely |
