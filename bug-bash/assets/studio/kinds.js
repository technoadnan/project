/* Projects and exercises open in the same workspace and get the same report.
 * What differs in their files, commands and words is in this table. */
const ROOKIE = "**Rookie is a weak assistant on purpose.** It does what you say, literally, and fills gaps with guesses. How you direct it and check it is part of the score.";
const CLOCK = "**The clock doesn't stop you.** You can keep going after it runs out.";

export const KINDS = {
  project: {
    word: "project", param: "p", folder: "projects",
    sheet: "REFLECTION.essay", tabs: ["OVERVIEW.md"], reasoning: "Design reasoning",
    test: "public test", beyond: "They only cover the basics, so check the README rules they don't mention.",
    style: "unittest", command: "python -m unittest",
    mine: "test_mine.py", extra: "test_extra.py",
    skeleton: (module) => `import unittest\n\nimport ${module}\n\n\nclass MyTests(unittest.TestCase):\n    def test_something(self):\n        self.fail("write me")\n`,
    tries: () => ["python test_client.py", "curl localhost:8000/", "python -m unittest -v"],
    help: `python test_client.py          run a script
python -c "print(1 + 1)"       run a line of Python
python -m unittest [-v] [name] run the public tests
curl [-i] [-X POST] [-H "K: v"] [-d '{"a": 1}'] localhost:8000/path`,
    notRun: (n) => `Run shows these ${n} public tests. They cover the basics. Submitting runs hidden tests that check every rule in the README.`,
    intro: () => [
      "**README.md is the spec.** The public tests only cover the basics. Hidden tests check every rule when you submit.",
      ROOKIE, "**REFLECTION.essay** asks why you built it the way you did.", CLOCK],
  },
  exercise: {
    word: "exercise", param: "ex", folder: "exercises",
    sheet: "QUESTIONS.quiz", tabs: ["OVERVIEW.md", "BUGS.md"], reasoning: "Code comprehension",
    test: "test", beyond: "Submitting runs a few more with other values, so check your change against the rule in the README, too.",
    style: "pytest", command: "python -m pytest",
    mine: "tests/test_mine.py", extra: "tests/test_extra.py",
    skeleton: (module) => `import ${module}\n\n\ndef test_something():\n    assert False, "write me"\n`,
    tries: (exercise) => ["python main.py", "python -m pytest -v", exercise.attempt],
    help: `python main.py                 run the program
python -c "print(1 + 1)"       run a line of Python
python -m pytest [-v] [-k TEXT] [FILE]
                               run the tests, or only some of them`,
    notRun: (n) => `Run shows these ${n} tests. One for each bug fails until you fix it, and the others keep watch over what already works. Submitting runs a few more with other values.`,
    intro: ({ bugs }) => [
      `**BUGS.md has ${bugs.length} tickets.** Each has a failing test, and hints if you get stuck. The tests are locked.`,
      "**README.md has the rules.** A few more tests try them with other values when you submit, so repair the cause.",
      ROOKIE, "**QUESTIONS.quiz** asks how the code works. It is worth 10 of the 100 points.", CLOCK],
  },
};

export const everyBug = (n) => (n === 1 ? "The bug is" : n === 2 ? "Both bugs are" : `All ${n} bugs are`);
export const kindOf = (project) => KINDS[project.exercise ? "exercise" : "project"];

/* "project.html?ex=card-game" is the exercise card-game. */
export const address = (page, kind, slug) => `${page}.html?${kind.param}=${slug}`;
export const home = (kind) => `index.html#${kind.folder}`;

export function fromAddress(search) {
  const given = new URLSearchParams(search);
  const kind = given.get("ex") ? KINDS.exercise : KINDS.project;
  return { kind, slug: (given.get(kind.param) || "").replace(/[^\w-]/g, "") };
}
