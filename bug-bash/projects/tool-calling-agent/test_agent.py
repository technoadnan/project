import unittest

from agent import Agent, BadReply, check_reply, run_tool


def scripted(*replies):
    waiting = list(replies)
    return lambda transcript: waiting.pop(0)


def call(call_id, tool, **args):
    return {"id": call_id, "tool": tool, "args": args}


TOOLS = {"add": lambda a, b: a + b}


class AgentTests(unittest.TestCase):
    def test_check_reply(self):
        for reply in ({"answer": "hi"}, {"calls": [call("c1", "add", a=1, b=2)]}):
            self.assertEqual(check_reply(reply), reply)
        with self.assertRaises(BadReply):
            check_reply({})

    def test_run_tool(self):
        self.assertEqual(run_tool(TOOLS, call("c1", "add", a=1, b=2)), {"id": "c1", "ok": True, "result": 3})

    def test_answer_at_once(self):
        self.assertEqual(Agent(scripted({"answer": "hi"}), {}).run("hello"),
                         {"answer": "hi", "transcript": [{"role": "user", "text": "hello"}, {"role": "assistant", "answer": "hi"}]})

    def test_calls(self):
        model = scripted({"calls": [call("c1", "add", a=1, b=2), call("c2", "add", a=3, b=4)]}, {"answer": "3 and 7"})
        done = Agent(model, TOOLS).run("add them")
        self.assertEqual(done["answer"], "3 and 7")
        self.assertIn({"role": "tool", "results": [{"id": "c1", "ok": True, "result": 3}, {"id": "c2", "ok": True, "result": 7}]},
                      done["transcript"])


if __name__ == "__main__":
    unittest.main()
