# Agent

`agent.py` runs the loop between a model and its tools. Both are plain functions.

```python
def model(transcript):          # returns a reply
    ...

agent = Agent(model, {"weather": lambda city: ...}, workers=4, max_turns=8, max_calls=20)
agent.run("Do I need a coat in Oslo?")    # {"answer": "Yes.", "transcript": [...]}
```

A reply of the model is one of these:

```python
{"answer": "Yes."}
{"calls": [{"id": "c1", "tool": "weather", "args": {"city": "Oslo"}}, ...]}
```

## `check_reply(reply)`

Returns the reply, or raises `BadReply`.

- A reply is an object with either an `answer`, a string, or `calls`, a list that isn't empty. Both, neither, or anything else
  raises `BadReply`.
- Each call has an `id` and a `tool`, both strings that aren't empty, and `args`, an object. No two calls in one reply share an
  id.

## `run_tool(tools, call)`

Calls `tools[tool](**args)` and returns `{"id": "c1", "ok": True, "result": ...}`.

- A tool that fails gives a result with `ok` false and the error as text, such as `ValueError: no such city`. A tool that doesn't
  exist does too. The loop goes on. Such a result is `{"id": "c1", "ok": False, "error": "ValueError: no such city"}`.
- A tool gets a copy of its arguments, and its result is copied too. Nothing a tool does later changes the transcript.

## `Agent.run_calls(calls, known)`

Runs the calls of one reply and returns their results. `known` has the earlier calls of this run: id -> (call, result). Use a
`ThreadPoolExecutor`.

- The calls of one reply run at the same time.
- At most `workers` tools run at any moment.
- The results are in the order of the calls, whichever tool finishes first. Every call gets a result.
- An id that was seen before in this run gets the saved result, and the tool doesn't run again.
- The same id with another tool or other arguments raises `BadReply`, and no tool of that reply runs.
- At most `max_calls` tools run in total. A reply that would go over it raises `OutOfBudget` before any of its calls runs.
  Repeated calls are free.

## `Agent.run(prompt)`

Asks the model, runs its calls, and asks again until it answers.

- The transcript is complete and in order: the prompt, each reply of the model, and the results of its calls.
- The model gets a copy of the transcript each time, so it can't change what was said.
- The model is asked at most `max_turns` times. Without an answer by then the run raises `OutOfBudget`.

```python
[{"role": "user", "text": "Do I need a coat in Oslo?"},
 {"role": "assistant", "calls": [{"id": "c1", "tool": "weather", "args": {"city": "Oslo"}}]},
 {"role": "tool", "results": [{"id": "c1", "ok": True, "result": -4}]},
 {"role": "assistant", "answer": "Yes."}]
```

## Files

| file | |
| --- | --- |
| `agent.py` | your work goes here |
| `server.py` | an HTTP API with a tiny stand-in for a model (locked) |
| `test_agent.py` | a few public tests (locked) |
| `test_client.py` | plays one conversation, change it freely |
