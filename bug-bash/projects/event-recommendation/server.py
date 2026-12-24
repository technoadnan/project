"""HTTP API for the shop. Locked: the grader uses its own copy."""

from datetime import datetime

from microweb import App, HTTPError

from campaigns import CAMPAIGNS, load
from recommender import recommend

app = App("recommendations")


@app.route("/recommendations/<campaign>/<customer_id>")
def recommendations(req, campaign, customer_id):
    customer = next((person for person in load("customers") if person["id"] == customer_id), None)
    if campaign not in CAMPAIGNS or customer is None:
        raise HTTPError(404, "not_found")
    try:
        now = datetime.fromisoformat(req.query.get("now", "2027-03-03T12:00"))
    except ValueError:
        raise HTTPError(400, "invalid_time") from None
    events = recommend(CAMPAIGNS[campaign], customer, load("events"), now)
    return {"events": [{**event, "starts": event["starts"].isoformat()} for event in events]}


if __name__ == "__main__":
    app.run()
