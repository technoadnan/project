# Image Transform Pipeline

`pipeline.py` runs images through a list of steps. The images of one batch are independent, the steps of one image are not.

```python
pipeline = Pipeline([rotate, shrink, watermark], workers=4, memory_budget=64_000_000)
for result in pipeline.run(images):
    ...
```

- `Image(id, data)` holds raw bytes (`bytes` or `bytearray`). Its original size is `len(image.data)`.
- A step is a function that gets a `bytearray` and returns the new data. It may change what it gets in place and return the
  same object. A step's name is `step.__name__`.

## `process(image)`

Runs one image through all steps in order and returns a `Result(id, ok, data, step, error)`.

- On success `ok` is true, `data` holds the result as `bytes`, and `step` and `error` are `None`.
- When a step fails, the image gets a result with `ok` false, `data` `None`, the name of the step and the error as text
  (`"ValueError: bad header"`). Its later steps don't run, and other images aren't affected.
- The steps work on a copy, so the caller's image never changes.

## `run(images)`

A generator: takes any iterable of images and yields one result per image.

- Images run on a `ThreadPoolExecutor` with `workers` threads.
- Results come back in the order of the input, whichever image finishes first.
- Images are admitted in input order. An image that doesn't fit yet waits, and no later image overtakes it.

An image is **in flight** from the moment it is handed to the pool until its result is handed to the caller. Finished results
that wait for an earlier image still count.

- The images in flight together never have more original bytes than `memory_budget`.
- An image larger than the whole budget is still processed, alone.
- At most `2 * workers` images are in flight, however small they are.
- The input is read lazily: apart from the images in flight, at most one image has been taken from it. You need that one to
  know its size.
- When the caller stops reading results, images that haven't started are cancelled.

## Files

| file | |
| --- | --- |
| `pipeline.py` | your work goes here |
| `steps.py` | a few example steps (locked) |
| `server.py` | an HTTP API that runs the steps on text (locked) |
| `test_pipeline.py` | a few public tests (locked) |
| `test_client.py` | a scratch script, change it freely |
