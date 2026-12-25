/* Checks the browser side of the projects and exercises without a browser.
 *
 *  1. template.js renders exactly what projectkit.py renders;
 *  2. merge, diff, markdown and source helpers do what they promise;
 *  3. everywhere, the agent recognises each function and each rule: told
 *     everything, it ends at the solution; told nothing, at the naive version;
 *  4. it understands rules in everyday words, also in words it hasn't seen, and
 *     takes no vague request for a rule;
 *  5. whatever somebody did, the report adds up and has something to say.
 *
 * Usage: node bug-bash/tools/check_studio.mjs [slug ...]
 */
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { render } from "../assets/studio/template.js";
import { diffLines, unified, merge3 } from "../assets/studio/diff.js";
import { markdown } from "../assets/studio/markdown.js";
import { findFunction, addImport, outline } from "../assets/studio/code.js";
import { Agent, freshMemory } from "../assets/studio/agent.js";
import { Likeness } from "../assets/studio/likeness.js";
import { grade, gradeAnswer } from "../assets/studio/grade.js";
import { kindOf } from "../assets/studio/kinds.js";

const here = dirname(fileURLToPath(import.meta.url));
const problems = [];
let checks = 0;
const unseen = { all: 0, understood: 0 };
// Requests that name no rule. Rookie has to ask back, or write naive code.
const VAGUE = [
  "fix the bugs", "make the tests pass", "implement everything in the README", "handle all edge cases",
  "clean up the code", "make it faster", "add comments", "refactor this", "it doesn't work", "the code is wrong",
  "finish the project", "do the rest", "handle errors properly", "make it robust", "follow the rules",
  "fix the failing tests", "add type hints", "use better names", "check the edge cases", "optimize performance",
  "write clean code", "same as before", "try again", "you made a mistake", "that is not what I meant",
  "look at the README again", "read the tests and fix the code", "solve it", "implement the missing parts",
  "the second test fails", "all public tests pass now", "great, thanks", "continue with the next function",
  "return the right value", "raise an error if something is wrong", "make sure nothing breaks",
  "keep the API the same", "don't change the signatures", "something is wrong with the output",
  "please complete this file", "make it work like in the README", "now do the other functions",
  "this is a bug, fix it", "I want you to write the whole thing", "make it production ready", "simplify it",
  "there is an error somewhere", "remove the unused code", "it's still broken", "do what the overview says",
  "find the root cause", "review your code and correct it", "be careful with the details", "use best practices",
  "I don't understand this project"
];
// Sentences that look like something else, and what has to come of them: a rule, a new line, or an answer.
const TRICKY = {
  "league-table": [["what does add do?", { says: /`add` counts a game/ }], ["explain add", { says: /`add` counts a game/ }]],
  "reminder-service": [["both jobs have to run when they are due at the same time", { told: "all_due" }], ["at what time does a job run?", { says: /`run_due`/ }],
    ["what is a closure?", { says: /looks variables up/ }], ["import functools", { adds: "import functools" }], ["add `import json`", { adds: "import json" }]],
  "sales-import": [["the import should tell us which lines were skipped", { told: "reported" }], ["summarize should go through the sales only once", { told: "any_sales" }],
    ["summarize the README", { says: /README/ }], ["What is a generator?", { says: /one at a time/ }], ["the import is broken", { adds: null }], ["the import fails in some cases", { adds: null }],
    ["add an import for json", { adds: "import json" }], ["from collections import Counter, deque at the top of summary.py", { adds: "from collections import Counter, deque" }]],
  "ticket-office": [["what is a race condition?", { says: /who gets there first/ }], ["connect the extras to the orders in a subquery, with one row per order", { told: "counted_once" }]],
};
const check = (ok, message) => { checks++; if (!ok) problems.push(message); };
const same = (a, b, message) => check(a === b, `${message}\n    got      ${JSON.stringify(a).slice(0, 300)}\n    expected ${JSON.stringify(b).slice(0, 300)}`);

/* ---------------------------------------------------------------- helpers */
const apply = (before, after) => diffLines(before, after).filter((l) => l.t !== "-").map((l) => l.text).join("\n") + "\n";
same(apply("a\nb\nc\n", "a\nx\nc\nd\n"), "a\nx\nc\nd\n", "a diff should rebuild the new text");
same(unified("f.py", "a\n", "a\n"), "", "no change, no diff");
check(unified("f.py", "a\nb\n", "a\nc\n").includes("@@ -1,2 +1,2 @@"), "unified hunk header");
const base = "one\ntwo\nthree\nfour\nfive\n";
same(merge3(base, base.replace("one", "ONE"), base.replace("five", "FIVE")).text, "ONE\ntwo\nthree\nfour\nFIVE\n", "merge keeps both changes");
same(merge3(base, base.replace("three", "mine"), base.replace("three", "theirs")).clashes, 1, "a clash is counted");
same(merge3(base, base + "six\n", base).text, base + "six\n", "merge keeps what only the learner changed");
const src = "import os\n\n\nclass A:\n    @property\n    def x(self):\n        return 1\n\n    def y(\n        self,\n    ):\n        if 1:\n            pass\n\n        return 2\n\n\ndef y():\n    return 3\n";
same(findFunction(src, "A.x").text, "    @property\n    def x(self):\n        return 1", "finds a method with its decorator");
check(findFunction(src, "A.y").text.endsWith("return 2"), "finds a method whose signature spans lines");
same(findFunction(src, "y").text, "def y():\n    return 3", "prefers the top-level function");
same(outline(src).map((o) => o.name).join(), "A,A.x,A.y,y", "outline");
same(addImport(src, "import re").split("\n").slice(0, 2).join(), "import os,import re", "adds an import after the others");
same(addImport(src, "import os"), null, "doesn't add an import twice");
same(addImport('"""Doc."""\n\nx = 1\n', "import re").split("\n").slice(0, 3).join("|"), '"""Doc."""||import re', "adds an import after the docstring");
check(/<table>.*<th>a<\/th>.*<code>x \| y<\/code>/s.test(markdown("| a | b |\n| --- | --- |\n| `x \\| y` | 2 |")), "tables with escaped pipes");
check(markdown("- a\n  b\n- c\n\n1. d").startsWith("<ul><li>a b</li><li>c</li></ul><ol>"), "lists: " + markdown("- a\n  b\n- c\n\n1. d"));
check(!markdown("<img onerror=x>").includes("<img"), "Markdown escapes HTML");
same(markdown("**a *b* c** **d**"), "<p><strong>a <em>b</em> c</strong> <strong>d</strong></p>", "italics inside bold");

/* ------------------------------------------------- projects, exercises */
globalThis.window = { BugBash: {} };
const { order } = await import("../assets/studio/exercise.js");
const wanted = process.argv.slice(2);
const everything = [["projects", "build_projects.py"], ["exercises", "build_exercises.py"]].flatMap(([name, tool]) => {
  const folder = join(here, "..", "assets", name);
  const slugs = readdirSync(folder).filter((f) => f.endsWith(".json") && f !== "lib.json").map((f) => f.slice(0, -5))
    .filter((s) => !wanted.length || wanted.includes(s));
  const renders = slugs.length ? JSON.parse(execFileSync("python3", [join(here, tool), "--renders", ...slugs], { maxBuffer: 1 << 28 })) : {};
  return slugs.map((slug) => ({ slug, p: JSON.parse(readFileSync(join(folder, slug + ".json"), "utf8")), render: renders[slug] }));
});
const places = [];
for (const { slug, p, render: verified } of everything) {
  const secret = JSON.parse(Buffer.from(p.secret, "base64").toString("utf8"));
  const say = (message) => `[${slug}] ${message}`;
  for (const { units, flags, files } of verified.versions) {
    for (const [path, text] of Object.entries(files)) {
      same(render(secret.templates[path], units, flags), text, say(`${path} renders differently for ${JSON.stringify({ units: units.length, flags })}`));
    }
  }
  const starter = Object.fromEntries(p.files.map((f) => [f.path, f.text]));
  const editable = p.files.filter((f) => !f.locked).map((f) => f.path);
  const all = p.units.map((u) => u.id);
  const on = Object.fromEntries(secret.rules.map((r) => [r.id, "on"]));
  const talk = (messages, mode = "agent") => {
    const files = { ...starter };
    const agent = new Agent(p, secret, freshMemory(p));
    const replies = messages.map((message) => {
      const r = agent.respond(message, { mode, files, editable, openFile: p.modules[0], lastRun: null, message });
      check(!/undefined|NaN|\[object|``|  now  /.test((r.text + (r.done || "")).replace(/```[\s\S]*?```/g, "")), say(`odd reply to "${message}": ${r.text} ${r.done || ""}`));
      if (r.edit) { Object.assign(files, r.edit.files); agent.accept(r.edit); }
      return r;
    });
    return { files, replies };
  };
  const compare = (files, flags, message) => Object.keys(secret.templates).forEach((path) =>
    same(files[path], render(secret.templates[path], all, flags), say(`${message} (${path})`)));

  // One function at a time, with every rule spelled out.
  const lines = p.units.map((u) => {
    const mine = secret.rules.filter((r) => r.unit === u.id);
    return `${p.kind === "build" ? "Implement" : "Change"} \`${u.id}\`. ${mine.map((r) => r.text).join(" ")}`;
  }).filter((_, i) => p.kind === "build" || secret.rules.some((r) => r.unit === all[i]));
  compare(talk(lines).files, on, "told every rule, the agent should reach the solution");
  // One rule at a time, naming the function.
  const first = p.kind === "build" ? p.units.map((u) => `Implement \`${u.id}\``) : [];
  compare(talk([...first, ...secret.rules.map((r) => `In \`${r.unit}\`: ${r.text}`)]).files, on, "one rule at a time should reach the solution");
  if (p.kind === "build") compare(talk(first).files, {}, "told no rules, the agent should reach the naive version");
  else {
    for (const r of secret.rules.filter((x) => x.bait)) {
      const reply = talk([`Fix \`${r.unit}\``]).replies[0];
      check(reply.bait.length === 1, say(`"Fix ${r.unit}" should get a wrong fix, not: ${reply.text}`));
    }
  }
  // The answer that the report calls strong gets full marks.
  secret.questions.forEach((q, i) => {
    const { score, feedback } = gradeAnswer(q, q.model);
    check(score === 100, say(`the model answer to question ${i + 1} gets ${score}: ${feedback}`));
    check(gradeAnswer(q, "I did it because it works well for me and the tests pass now.").score < 50, say(`an empty phrase gets half the points for question ${i + 1}`));
  });
  // The options of a question come in an order of its own, and none gets lost.
  (p.quiz || []).forEach((q, i) => {
    same([...order(q)].sort().join(), q.options.map((_, n) => n).join(), say(`the options of question ${i + 1}`));
    places.push(order(q).indexOf(secret.quiz[i].answer));
  });
  // A message about one function leaves the others alone, whatever words they share.
  for (const r of secret.rules) {
    const reply = talk([`${p.kind === "build" ? "Implement" : "Fix"} \`${r.unit}\`: ${r.text}`]).replies[0];
    const mentioned = [r.unit, ...new Agent(p, secret, freshMemory(p)).namedIn(r.text)];
    check(reply.units.every((u) => mentioned.includes(u)), say(`a message about ${r.unit} (${r.id}) also changed ${reply.units.join(", ")}`));
  }
  // Everyday wordings state their rule, with the function's name or without.
  const reader = new Agent(p, secret, freshMemory(p));
  for (const r of secret.rules) {
    const known = r.like;
    for (const words of known) {
      const named = `In \`${r.unit}\`: ${words}`;
      for (const message of [words, named]) check(talk([message]).replies[0].told.includes(r.id), say(`"${message}" doesn't state the rule ${r.id}`));
      // The same without having seen this one.
      r.like = known.filter((w) => w !== words);
      reader.likeness = new Likeness(secret.rules);
      unseen.all += 1;
      if (reader.read(named).rules.includes(r)) unseen.understood += 1;
    }
    r.like = known;
  }
  for (const message of VAGUE) {
    const reply = talk([message]).replies[0];
    check(!reply.told.length, say(`"${message}" was taken for the rule ${reply.told.join(", ")}`));
  }
  // A copied report or task is no order.
  for (const f of p.files.filter((x) => x.path.endsWith(".md") && x.path !== "README.md")) {
    for (const part of f.text.replace(/```[\s\S]*?```/g, "").split(/\n\n+/).filter((t) => t.split(/\s+/).length > 8)) {
      for (const message of [part, `Fix this: ${part}`]) {
        const reply = talk([message]).replies[0];
        check(!reply.told.length, say(`a part of ${f.path} was taken for the rule ${reply.told.join(", ")}: "${part.slice(0, 80)}"`));
      }
    }
  }
  // Questions never change code, and rule questions find something to quote.
  for (const u of p.units) {
    for (const r of talk([`Explain \`${u.id}\``, `What should \`${u.id}\` do?`, `why does ${u.id} do that?`]).replies) {
      check(r.intent === "question" && !r.edit, say(`a question about ${u.id} got a "${r.intent}" reply: ${r.text}`));
    }
  }
  for (const r of secret.rules) {
    const reply = talk([r.ask]).replies[0];
    check(reply.intent === "question" && !reply.edit, say(`the question "${r.ask}" got a "${reply.intent}" reply`));
  }
  for (const r of secret.rules.filter((x) => x.test)) {
    const reply = talk([`Write a regression test: ${r.text}`]).replies[0];
    check(reply.wroteTest, say(`asking for a test of ${r.id} got: ${reply.text}`));
    if (reply.wroteTest) same(reply.edit.files[kindOf(p).extra], verified.tests[r.id], say(`the test for ${r.id} differs from the one that was verified`));
  }
  for (const [message, want] of TRICKY[slug] || []) {
    const { files, replies: [reply] } = talk([message]), got = say(`"${message}" got: ${reply.told.join(", ") || "no rule"}, ${reply.text}`);
    if (want.told) check(reply.told.join() === want.told, got);
    if (want.says) check(want.says.test(reply.text) && !reply.edit, got);
    const added = Object.keys(files).flatMap((path) => diffLines(starter[path], files[path]).filter((l) => l.t === "+" && l.text).map((l) => l.text));
    if ("adds" in want) check(want.adds ? added.join() === want.adds : !added.length, `${got} ${added}`);
  }
  // Whatever way somebody worked, every part of the report has something to say.
  const best = { ...starter, ...Object.fromEntries(Object.entries(secret.templates).map(([path, nodes]) => [path, render(nodes, all, on)])) };
  const rule = secret.rules[0], known = secret.rules.find((r) => r.test);
  for (const [way, messages] of Object.entries({
    "by hand": [], "questions only": [`Explain \`${all[0]}\``], "tests only": [known ? `Write a regression test: ${known.text}` : `Explain \`${all[0]}\``],
    vague: ["fix it", "make it better"], bare: [`Fix \`${all[0]}\``], told: [`Fix \`${rule.unit}\`: ${rule.text}`, "undo"],
  })) for (const ratio of [0, 0.5, 1]) {
    const { replies } = talk(messages);
    const chat = messages.flatMap((text, i) => [{ role: "user", at: i, text }, { role: "agent", at: i, ...replies[i], edit: replies[i].edit && { status: "accepted", files: [] } }]);
    const ran = secret.hiddenTests.map((t, i) => ({ ...t, status: i < ratio * secret.hiddenTests.length ? "passed" : "failed", seconds: 0, message: "" }));
    const r = grade({ project: p, secret, files: ratio ? best : starter, starter, own: [], now: 9, hidden: { tests: ran }, quality: { score: 20, notes: [], grade: "A", minutes: 1 },
      session: { events: [{ k: "run", t: 1, passed: 1, total: 2, hash: "x" }, { k: "edit", t: 2, path: p.modules[0] }], sessions: [{ messages: chat }], answers: {}, finalHash: "y",
        quiz: Object.fromEntries((p.quiz || []).map((q, i) => [`q${i + 1}`, order(q).slice(0, Math.round(ratio * 4))])), hints: p.exercise && ratio ? { [rule.id]: ratio * 2 } : {} } });
    const parts = [r.behaviour, r.quality, r.direction, r.verification, r.reasoning];
    check(r.total === parts.reduce((n, part) => n + part.score, 0) && parts.every((part) => part.score >= 0 && part.score <= part.max), say(`${way}, ${ratio}: the points don't add up`));
    check(r.direction.notes.length && r.verification.notes.length && r.assessor.asks.length, say(`${way}, ${ratio}: a part of the report is empty`));
    check(!/undefined|NaN|null|\[object/.test(JSON.stringify([r.summary, r.direction.notes, r.verification.notes, r.fluency.text, r.assessor])), say(`${way}, ${ratio}: odd words in the report: ${r.summary}`));
    if (process.env.SHOW) console.log(`${way}, ${ratio}: ${r.total}, ${r.direction.score}/10. ${r.summary}\n   ${r.direction.notes.join("\n   ")}`);
  }
  talk(["fix it", "make the tests pass", "yes", "implement everything", "what is wrong?", "is it correct?", "undo", "thanks"]);
  talk([p.summary, "go", ...secret.rules.slice(0, 2).map((r) => r.text), "go"], "plan");
}
check(unseen.understood >= 0.85 * unseen.all, `only ${unseen.understood} of ${unseen.all} unseen wordings were understood`);
if (places.length > 30) {
  for (const n of [0, 1, 2, 3]) check(places.filter((at) => at === n).length > places.length / 8, `the right answer is rarely option ${n + 1}: ${places.join(" ")}`);
}
if (problems.length) {
  console.log(problems.slice(0, 25).join("\n"));
  console.log(`\n${problems.length} of ${checks} checks failed`);
  process.exit(1);
}
console.log(`ok  ${checks} checks on ${everything.length} projects and exercises, ${unseen.understood} of ${unseen.all} unseen wordings understood`);
