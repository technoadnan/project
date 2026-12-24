"""HTTP API with a tiny stand-in for a model. Locked: the grader uses its own copy."""

from microweb import App, HTTPError

from agent import Agent, AgentError

app = App("agent")
WEATHER = {"Oslo": -4, "Lisbon": 21}


def weather(city):
    if city not in WEATHER:
        raise ValueError("no such city")
    return WEATHER[city]


def model(transcript):
    """Asks for the weather of every city in the prompt, then answers."""
    last = transcript[-1]
    if last["role"] == "user":
        cities = [word.strip("?.,") for word in last["text"].split() if word[:1].isupper()]
        return {"calls": [{"id": f"c{n}", "tool": "weather", "args": {"city": city}} for n, city in enumerate(cities)]}
    return {"answer": "; ".join(str(result.get("result", result.get("error"))) for result in last["results"])}


@app.errorhandler(AgentError)
def failed(exc):
    return {"error": type(exc).__name__, "message": str(exc)}, 502


@app.route("/ask", methods=["POST"])
def ask(req):
    body = req.json()
    if not isinstance(body, dict) or not isinstance(body.get("prompt"), str):
        raise HTTPError(400, "invalid", "prompt must be text")
    return Agent(model, {"weather": weather}).run(body["prompt"])


if __name__ == "__main__":
    app.run()
