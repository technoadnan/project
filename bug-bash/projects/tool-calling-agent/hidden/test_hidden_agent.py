import copy
import time
import unittest

from agent import Agent, BadReply, OutOfBudget, check_reply, run_tool
from racecheck import together


def call(call_id, tool="echo", **args):
    return {"id": call_id, "tool": tool, "args": args}


class Script:
    """A model that sends these replies and remembers what it was shown."""

    def __init__(self, *replies):
        self.replies, self.shown = list(replies), []

    def __call__(self, transcript):
        self.shown.append(copy.deepcopy(transcript))
        if len(self.shown) > len(self.replies):
            raise AssertionError("the model was asked too often")
        return self.replies[len(self.shown) - 1]


class Tools(dict):
    """Tools that count what runs."""

    def __init__(self):
        super().__init__(echo=self.echo, fail=self.fail, slow=self.slow, meet=together(3, timeout=1))
        self.ran, self.running, self.peak = [], 0, 0

    def echo(self, **args):
        self.ran.append(args)
        return args

    def fail(self, **args):
        self.ran.append(args)
        raise ValueError("no such city")

    def slow(self, n, seconds=0.002):
        self.ran.append(n)
        self.running += 1
        self.peak = max(self.peak, self.running)
        time.sleep(seconds)
        self.running -= 1
        return n


class Base(unittest.TestCase):
    def setUp(self):
        self.tools = Tools()

    def run_agent(self, *replies, **options):
        self.model = Script(*replies)
        return Agent(self.model, self.tools, **options).run("go")

    def results(self, *calls, **options):
        return self.run_agent({"calls": list(calls)}, {"answer": "done"}, **options)["transcript"][-2]["results"]


class Replies(Base):
    """What the model sends"""

    def test_answer_or_calls(self):
        """A reply has an answer or calls, not both and not neither"""
        for reply in ({}, None, "hi", [], {"answer": None}, {"answer": 5}, {"calls": []}, {"calls": None}, {"calls": "x"},
                      {"text": "hi"}, {"answer": "hi", "calls": [call("c1")]}):
            with self.assertRaises(BadReply, msg=repr(reply)):
                check_reply(reply)

    def test_calls(self):
        """Every call is complete, and ids are used once per reply"""
        good = call("c1")
        for wrong in (None, "c1", {}, {"id": "c1", "tool": "echo"}, {**good, "id": ""}, {**good, "id": 1}, {**good, "tool": None},
                      {**good, "args": []}, {**good, "args": None}):
            with self.assertRaises(BadReply, msg=repr(wrong)):
                check_reply({"calls": [call("c0"), wrong]})
        with self.assertRaises(BadReply):
            check_reply({"calls": [good, good]})

    def test_nothing_runs_for_a_bad_reply(self):
        """One broken call, and no tool runs"""
        with self.assertRaises(BadReply):
            self.run_agent({"calls": [call("c1"), {"id": "c2", "tool": "echo", "args": "x"}]})
        self.assertEqual(self.tools.ran, [])


class Calls(Base):
    """Running tools"""

    def test_errors(self):
        """A failing or unknown tool gives an error result, and the run goes on"""
        results = self.results(call("c1", "fail"), call("c2", "nothing"), call("c3", "echo", a=1), call("c4", "slow", wrong=1))
        self.assertEqual([(result["id"], result["ok"]) for result in results], [("c1", False), ("c2", False), ("c3", True), ("c4", False)])
        self.assertEqual(results[0]["error"], "ValueError: no such city")
        self.assertIn("nothing", results[1]["error"])

    def test_same_time(self):
        """The calls of one reply run at the same time"""
        results = self.results(call("c1", "meet"), call("c2", "meet"), call("c3", "meet"), workers=3)
        self.assertEqual([result["ok"] for result in results], [True, True, True])

    def test_workers(self):
        """No more than `workers` tools run at once"""
        for workers in (1, 2, 3):
            self.tools = Tools()
            self.results(*(call(f"c{n}", "slow", n=n) for n in range(7)), workers=workers)
            self.assertLessEqual(self.tools.peak, workers)
            self.assertEqual(sorted(self.tools.ran), list(range(7)))

    def test_order(self):
        """Results come in the order of the calls"""
        results = self.results(*(call(f"c{n}", "slow", n=n, seconds=(4 - n) / 200) for n in range(4)))
        self.assertEqual([(result["id"], result["result"]) for result in results], [(f"c{n}", n) for n in range(4)])

    def test_tools_get_copies(self):
        """A tool can't change the transcript, neither through its arguments nor through its result"""
        kept = []

        def greedy(items):
            items.append("more")
            kept.append(items)
            return items

        self.tools["greedy"] = greedy
        done = self.run_agent({"calls": [call("c1", "greedy", items=["a"])]}, {"calls": [call("c2")]}, {"answer": "done"})
        kept[0].append("later")
        self.assertEqual(done["transcript"][1]["calls"][0]["args"], {"items": ["a"]})
        self.assertEqual(done["transcript"][2]["results"][0]["result"], ["a", "more"])
        args = {"items": []}
        run_tool({"greedy": greedy}, {"id": "c", "tool": "greedy", "args": args})
        self.assertEqual(args, {"items": []})


class Repeated(Base):
    """Repeated calls"""

    def test_saved_result(self):
        """A known id gets the saved result, in its place"""
        done = self.run_agent({"calls": [call("c1", "slow", n=1), call("c2", "fail")]},
                              {"calls": [call("c3", "slow", n=3), call("c2", "fail"), call("c1", "slow", n=1)]}, {"answer": "done"})
        results = done["transcript"][4]["results"]
        self.assertEqual([(result["id"], result["ok"]) for result in results], [("c3", True), ("c2", False), ("c1", True)])
        self.assertEqual(len(self.tools.ran), 3)

    def test_other_call_with_the_same_id(self):
        """A known id with another call is refused before anything runs"""
        for other in (call("c1", a=2), call("c1", "slow", a=1), call("c1")):
            self.tools = Tools()
            with self.assertRaises(BadReply):
                self.run_agent({"calls": [call("c1", a=1)]}, {"calls": [call("c2"), other]})
            self.assertEqual(self.tools.ran, [{"a": 1}])

    def test_runs_are_separate(self):
        """Another run starts without saved results"""
        replies = [{"calls": [call("c1", a=1)]}, {"answer": "done"}]
        agent = Agent(Script(*replies, *replies), self.tools)
        self.assertEqual([agent.run("go")["answer"] for _ in range(2)], ["done", "done"])
        self.assertEqual(len(self.tools.ran), 2)


class Budgets(Base):
    """Budgets"""

    def test_turns(self):
        """The model is asked `max_turns` times at most"""
        replies = [{"calls": [call(f"c{n}")]} for n in range(3)]
        with self.assertRaises(OutOfBudget):
            self.run_agent(*replies, max_turns=3)
        self.assertEqual(len(self.model.shown), 3)
        self.assertEqual(self.run_agent(*replies[:2], {"answer": "done"}, max_turns=3)["answer"], "done")

    def test_calls_in_total(self):
        """A reply over the budget doesn't run at all"""
        with self.assertRaises(OutOfBudget):
            self.run_agent({"calls": [call("c1"), call("c2")]}, {"calls": [call("c3"), call("c4")]}, max_calls=3)
        self.assertEqual(len(self.tools.ran), 2)

    def test_repeated_calls_are_free(self):
        """Repeated calls don't count"""
        same = {"calls": [call("c1"), call("c2")]}
        self.assertEqual(self.run_agent(same, same, same, {"calls": [call("c3")]}, {"answer": "done"}, max_calls=3)["answer"], "done")


class Transcript(Base):
    """The transcript"""

    def test_complete(self):
        """Prompt, replies and results are there, in order"""
        done = self.run_agent({"calls": [call("c1", a=1)]}, {"answer": "done"})
        expected = [{"role": "user", "text": "go"}, {"role": "assistant", "calls": [call("c1", a=1)]},
                    {"role": "tool", "results": [{"id": "c1", "ok": True, "result": {"a": 1}}]},
                    {"role": "assistant", "answer": "done"}]
        self.assertEqual(done, {"answer": "done", "transcript": expected})
        self.assertEqual(self.model.shown, [expected[:1], expected[:3]])

    def test_model_gets_a_copy(self):
        """A model that changes what it is shown changes nothing"""
        def model(transcript):
            first = len(transcript) == 1
            transcript[0]["text"] = "changed"
            transcript.append({"role": "user", "text": "extra"})
            return {"calls": [call("c1")]} if first else {"answer": "done"}

        done = Agent(model, self.tools, max_turns=3).run("go")
        self.assertEqual([message["role"] for message in done["transcript"]], ["user", "assistant", "tool", "assistant"])
        self.assertEqual(done["transcript"][0]["text"], "go")
