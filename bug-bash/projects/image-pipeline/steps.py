"""Example steps. An image is just a row of grey values here, one byte per pixel."""


def invert(data):
    for i, value in enumerate(data):
        data[i] = 255 - value
    return data


def shrink(data):
    """Every second pixel."""
    return data[::2]


def check_header(data):
    if data[:1] == b"\x00":
        raise ValueError("bad header")
    return data
