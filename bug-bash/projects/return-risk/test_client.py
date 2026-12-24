"""Scratch file: try the scores with `python test_client.py`."""

from risk import assess, assess_batch

if __name__ == "__main__":
    monday = assess({"rating": 1, "value": 250, "account_age": 10})
    print("monday:", monday["score"], monday["scores"])
    tuesday = assess({"rating": 4, "value": 20, "account_age": 900})
    print("tuesday:", tuesday["score"], tuesday["scores"])
    print("monday again:", monday["score"], monday["scores"])
    for answer in assess_batch([{"rating": 4, "value": 50, "account_age": 30}, {"rating": 9, "value": 1, "account_age": 1}]):
        print(answer)
