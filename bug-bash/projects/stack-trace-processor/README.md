# Stack traces

`stacks.py` turns samples of a call stack into events for a timeline.

```python
processor = TraceProcessor()
processor.feed({"time": 1, "stack": ["main", "load"]})
# [{"time": 1, "kind": "start", "name": "main", "depth": 1}, {"time": 1, "kind": "start", "name": "load", "depth": 2}]
processor.feed({"time": 2, "stack": ["main", "save"]})
# [{"time": 2, "kind": "end", "name": "load", "depth": 2}, {"time": 2, "kind": "start", "name": "save", "depth": 2}]
processor.finish()
# [{"time": 2, "kind": "end", "name": "save", "depth": 2}, {"time": 2, "kind": "end", "name": "main", "depth": 1}]
```

## `check_sample(sample, last_time)`

Returns `(time, stack)`, or raises `InvalidSample`. `last_time` is the time of the sample before, or `None`.

- `time` is a finite number, and later than that of the sample before. The same time again is invalid.
- `stack` is a list of names, the outermost first. A name is a string that isn't empty. The list itself can be empty, when the
  program is idle.
- The profiler reuses one list for all samples, so `check_sample` returns a copy of the stack.

## `runs(samples)`

Yields `{"from", "to", "stack", "samples"}` for neighbouring samples with the same stack: the first and the last time, the stack,
and how many samples there were. It checks the samples and reads them one at a time, like `events`.

- Only samples that follow each other are merged. When a stack comes back later, it is a new run.
- The last run is reported when the recording ends.

## `TraceProcessor(confirm=1)`

**`feed(sample)`** takes the next sample and returns a list of events.

- A frame is its whole path: `parse` below `load` isn't `parse` below `save`. When a frame ends, everything inside it ends too.
- Frames end from the inside out: the innermost first. They start from the outside in.
- In one sample, the ends come before the starts.
- With `confirm=N`, a frame starts only once it was seen in N samples in a row. The event has the time of the N-th sample. A
  frame that never started never ends.
- A frame that is missing in one sample starts counting from zero again.
- An invalid sample raises `InvalidSample` and changes nothing. The next valid one continues as if it had never come.

**`finish()`** ends everything that is still open, at the time of the last sample.

**`snapshot()`** returns the state as dicts, lists, strings and numbers, so that it can be saved as JSON.
**`TraceProcessor.restore(snapshot)`** makes a processor from it.

- A restored processor continues with exactly the same events, also for frames that aren't confirmed yet.

## `events(samples, confirm=1)`

Yields all events of a recording, and at the end those of `finish()`.

- Reads one sample at a time and yields its events before it reads the next one. A recording may not fit into memory.

## Files

| file | |
| --- | --- |
| `stacks.py` | your work goes here |
| `server.py` | an HTTP API that receives samples (locked) |
| `test_stacks.py` | a few public tests (locked) |
| `test_client.py` | draws a small timeline, change it freely |
