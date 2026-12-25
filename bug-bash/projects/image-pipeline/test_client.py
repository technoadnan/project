"""Scratch file: try the pipeline with `python test_client.py`."""

from pipeline import Image, Pipeline
from steps import check_header, invert, shrink


def images():
    for i, data in enumerate((b"\x01\x02\x03\x04", b"\x00broken", b"\xff" * 6)):
        print("  read image", i)
        yield Image(f"image-{i}", data)


if __name__ == "__main__":
    pipeline = Pipeline([check_header, invert, shrink], workers=2, memory_budget=8)
    for result in pipeline.run(images()):
        print(result)
