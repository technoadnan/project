"""HTTP API that runs the example steps on text. Locked: the grader uses its own copy."""

from microweb import App, HTTPError

from pipeline import Image, Pipeline
from steps import check_header, shrink

app = App("pipeline")


@app.route("/batches", methods=["POST"])
def batch(req):
    body = req.json()
    texts = body.get("images") if isinstance(body, dict) else None
    if not isinstance(texts, list) or not all(isinstance(t, str) for t in texts):
        raise HTTPError(400, "invalid", "images is a list of texts")
    images = (Image(f"image-{i}", text.encode()) for i, text in enumerate(texts))
    pipeline = Pipeline([check_header, shrink], workers=2, memory_budget=1000)
    return {"results": [{**r._asdict(), "data": r.data and r.data.decode(errors="replace")} for r in pipeline.run(images)]}


if __name__ == "__main__":
    app.run()
