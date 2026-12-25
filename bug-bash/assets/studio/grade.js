/* Turns a finished session into a report.
 *
 * Every number comes from something that was measured: hidden tests, checks on
 * the syntax tree, and the log of what was asked, run and changed. There is no
 * AI judge, so the same work always gets the same score. The split follows the
 * published one for this kind of assessment: 50 behaviour, 20 quality, and 10
 * each for direction, verification and reasoning. In an exercise, behaviour is
 * about its bugs, and the reasoning is a quiz about the code.
 */
import { diffLines, counts } from "./diff.js";
import { kindOf, everyBug } from "./kinds.js";

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const quote = (s) => "`" + s + "`";
const list = (parts) => (parts.length < 2 ? parts[0] || ""
  : `${parts.slice(0, -1).join(", ")}${parts.length > 2 || parts.some((p) => p.includes(",")) ? "," : ""} and ${parts[parts.length - 1]}`);
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const passed = (t) => t.status === "passed" || t.status === "skipped";
const TRIES = [100, 50, 25];    // what a right answer in the quiz is worth, by the number of tries

/* A short fingerprint of the learner's modules, to tell if a run is stale. */
export function fingerprint(files, modules) {
  let h = 2166136261;
  for (const path of [...modules].sort()) {
    for (const c of `${path}\n${files[path] || ""}`) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  }
  return (h >>> 0).toString(36);
}

export function gradeAnswer(question, answer) {
  const text = (answer || "").trim();
  const words = text.split(/\s+/).filter(Boolean).length;
  const model = question.model;
  if (words < 4) {
    return { score: 0, question: question.text, answer: text, model, checks: question.points.map((p) => ({ label: p.label, ok: false })),
      feedback: text ? "Too short to assess. Say what you decided and why." : "Not answered." };
  }
  const checks = question.points.map((p) => ({ label: p.label, ok: new RegExp(p.match, "is").test(text), missing: p.missing, weight: p.weight }));
  let score = checks.reduce((n, c) => n + (c.ok ? c.weight : 0), 0);
  const notes = [];
  const hit = checks.filter((c) => c.ok), miss = checks.filter((c) => !c.ok);
  notes.push(!miss.length ? "Covers every point an assessor would look for." : hit.length ? `Covers ${hit.length} of the ${checks.length} points an assessor would look for.` : "Doesn't get to the points an assessor would look for.");
  miss.forEach((c) => notes.push(c.missing));
  for (const [pattern, why] of question.avoid || []) {
    if (new RegExp(pattern, "is").test(text)) { score -= 25; notes.push(why); }
  }
  const reasons = /\b(because|so that|since|otherwise|or else|so|which means|therefore|would|if|that way)\b/i.test(text);
  if (!reasons && (miss.length || words < 30)) { score -= 10; notes.push("Say why, not only what."); }
  if (words < 12) { score -= 10; notes.push("One more sentence would make the reasoning checkable."); }
  return { score: clamp(score, 0, 100), question: question.text, answer: text, model, checks: checks.map(({ label, ok }) => ({ label, ok })), feedback: notes.join(" ") };
}

function behaviour(project, secret, hidden) {
  const ran = new Map(((hidden && hidden.tests) || []).map((t) => [t.id, t]));
  const broken = ((hidden && hidden.tests) || []).find((t) => t.broken);
  const tests = secret.hiddenTests.map((t) => {
    const row = ran.get(t.id);
    return { ...t, status: row ? row.status : "error", seconds: row ? row.seconds : 0,
      message: row ? row.message || "" : broken ? broken.message : (hidden && hidden.timeout) ? "The run was stopped after its time limit. Look for a loop that never ends." : "The tests could not start." };
  });
  const ok = tests.filter(passed).length;
  const failing = new Set(tests.filter((t) => !passed(t)).flatMap((t) => t.rules));
  // A rule counts as met when every test that depends on it passes.
  const missed = secret.rules.filter((r) => failing.has(r.id) && (secret.ruleTests[r.id] || []).every((id) => !passed(tests.find((t) => t.id === id) || {})));
  const missedIds = new Set(missed.map((r) => r.id));
  const met = secret.rules.filter((r) => (secret.ruleTests[r.id] || []).every((id) => passed(tests.find((t) => t.id === id) || {})));
  // An exercise is about its bugs. What worked before only counts if it is broken now.
  const about = project.exercise ? tests.filter((t) => t.rules.length) : tests;
  const broke = project.exercise ? tests.filter((t) => !t.rules.length && !passed(t)) : [];
  const ratio = clamp((about.filter(passed).length - broke.length) / about.length, 0, 1);
  const score = ok === tests.length ? 50 : Math.min(49, Math.round(50 * ratio));
  return { score, max: 50, tests, passed: ok, total: tests.length, met, missed, unsure: secret.rules.filter((r) => !missedIds.has(r.id) && !met.includes(r)), ratio, broke,
    bugs: project.exercise ? project.bugs.map((bug, i) => bugState(bug, secret.bugs[i], secret.rules[i], tests)) : null };
}

/* Every bug has two tests: the one from its ticket, and one with other values. */
function bugState({ id, title, test }, { file, explain, pattern }, rule, tests) {
  const own = tests.filter((t) => t.rules.includes(id)), right = own.filter(passed);
  const state = right.length === own.length ? "fixed" : !right.length ? "open" : right.some((t) => t.id.endsWith(`.${test}`)) ? "narrow" : "partly";
  return { id, title, file, state, rule: rule.text, ...(state === "fixed" ? { explain, pattern } : {}) };
}

function talk(session) {
  const turns = [];
  for (const s of session.sessions) {
    s.messages.forEach((m, i) => {
      if (m.role === "user") turns.push({ ask: m, reply: s.messages[i + 1] && s.messages[i + 1].role === "agent" ? s.messages[i + 1] : null });
    });
  }
  return turns.filter((t) => t.reply);
}

const WORTH = { literal: 1, test: 1, plan: 0.9, vague: 0.1, blocked: 0.5, done: 0.7 };

function direction(project, secret, session, b) {
  const turns = talk(session);
  const work = turns.filter((t) => ["edit", "literal", "test", "vague", "plan", "done", "blocked"].includes(t.reply.intent));
  const label = (id) => (secret.rules.find((r) => r.id === id) || {});
  const notes = [];
  const refused = work.filter((t) => t.reply.edit && ["rejected", "undone"].includes(t.reply.edit.status)).length;
  const vague = work.filter((t) => t.reply.intent === "vague").length;
  const unclear = `${cap(plural(vague, "request"))} ${vague === 1 ? "was" : "were"} too vague to act on, and Rookie had to ask what you meant.`;
  const landed = work.filter((t) => t.reply.edit && t.reply.edit.status === "accepted");
  if (landed.every((t) => t.reply.intent === "test")) {
    const runs = session.events.filter((e) => e.k === "run").length;
    const readFirst = session.events.some((e) => e.k === "open" && ["README.md", "BUGS.md"].includes(e.path));
    let score = 5 + (runs >= 2 ? 1 : 0) + (runs >= 4 ? 1 : 0) + (readFirst ? 1 : 0) + (b.ratio === 1 ? 1 : 0) + (landed.length ? 1 : 0) - (vague ? 1 : 0);
    if (b.ratio < 0.5) score = Math.min(score, 4);
    notes.push(landed.length ? "You wrote the code yourself and had Rookie write tests, so this score comes from how you worked by hand."
      : work.length ? "None of the final code came from Rookie, so this score comes from how you worked by hand."
        : turns.length ? "You only asked Rookie questions and made every change yourself, so this score comes from how you worked by hand."
          : "You worked without Rookie, so this score comes from how you worked by hand.");
    if (vague) notes.push(unclear);
    if (refused) notes.push(`You turned down ${plural(refused, "edit")} that didn't do what you wanted.`);
    notes.push(runs >= 2 ? `You worked in steps, with ${plural(runs, "test run")} along the way.` : "Work in smaller steps and run the tests between them, so a wrong turn shows up early.");
    return { score: clamp(score, 0, landed.length ? 10 : 9), max: 10, notes, specificity: null, turns, work: [] };
  }
  const values = work.map((t) => {
    const r = t.reply;
    if (r.intent !== "edit") return WORTH[r.intent];
    const asked = (r.told || []).length, left = (r.naive || []).length + (r.bait || []).length;
    return asked ? clamp(1 - 0.12 * left, 0.6, 1) : 0.35;
  });
  const specificity = values.reduce((n, v) => n + v, 0) / values.length;
  // Gaps the agent left or bugs it papered over: did they get caught?
  const metIds = new Set(b.met.map((r) => r.id));
  const gaps = [...new Set(landed.flatMap((t) => [...(t.reply.naive || []), ...(t.reply.bait || [])]))];
  const caught = gaps.filter((id) => metIds.has(id));
  const planned = work.some((t) => t.reply.intent === "plan") || turns.some((t) => t.reply.intent === "question");
  let score = 5 * specificity + 3 * (gaps.length ? caught.length / gaps.length : 1) + (refused || planned ? 2 : specificity >= 0.85 ? 2 : 1);
  if (b.ratio < 0.5) score = Math.min(score, 5);

  const best = work.filter((t) => t.reply.intent === "edit" && (t.reply.told || []).length).sort((x, y) => y.reply.told.length - x.reply.told.length)[0];
  if (best) {
    const rule = label(best.reply.told[0]);
    notes.push(`You gave Rookie the rule itself (“${rule.text}”) rather than only naming a function.`);
  }
  const exact = work.filter((t) => t.reply.intent === "literal").length;
  if (exact) notes.push(`${cap(plural(exact, "request"))} said exactly what to change, so there was nothing to guess.`);
  const bare = work.filter((t) => t.reply.intent === "edit" && !(t.reply.told || []).length).length;
  if (bare) notes.push(`${cap(plural(bare, "request"))} named a function but no rule, so Rookie filled the gaps with its own choices.`);
  if (vague) notes.push(unclear);
  if (caught.length) notes.push(`You caught ${caught.length === 1 ? "a gap" : plural(caught.length, "gap")} in what Rookie wrote, for example: “${label(caught[0]).text}”`);
  const open = gaps.filter((id) => !metIds.has(id));
  if (open.length) notes.push(`Rookie's version of ${quote(label(open[0]).unit.split(".").pop())} breaks a rule, and you kept it: “${label(open[0]).text}”`);
  if (refused) notes.push(`You turned down ${plural(refused, "edit")} that didn't do what you wanted.`);
  if (!notes.length) notes.push(`${cap(plural(landed.length, "change"))} from Rookie went in.`);
  return { score: clamp(Math.round(score), 0, 10), max: 10, notes: notes.slice(0, 4), specificity, gaps, caught, refused, turns, work };
}

function verification(project, session, own, now, b) {
  const events = session.events;
  const changes = events.filter((e) => ["edit", "accept"].includes(e.k) && (e.paths || [e.path]).some((p) => project.modules.includes(p)));
  const runs = events.filter((e) => e.k === "run");
  const notes = [];
  if (!changes.length && !runs.length) return { score: 0, max: 10, notes: ["Nothing was changed or run."], runs: 0 };
  const first = changes[0];
  const baseline = first ? runs.some((r) => r.t <= first.t) : runs.length > 0;
  let score = baseline ? 2 : runs.length ? 0.5 : 0;
  if (baseline && project.kind === "debug") notes.push("You ran the tests before changing anything, so you knew what was broken.");
  else if (!baseline && runs.length) notes.push(project.kind === "debug" ? "Your first change came before your first test run. Reproduce the problem first."
    : "Your first change came before your first test run. One run at the start shows what the public tests check.");

  const agentEdits = changes.filter((e) => e.k === "accept");
  const steps = agentEdits.length ? agentEdits : changes;
  const checked = steps.filter((e, i) => {
    const until = i + 1 < steps.length ? steps[i + 1].t : now;
    return runs.some((r) => r.t > e.t && r.t <= until);
  }).length;
  const share = steps.length ? checked / steps.length : 0;
  score += 3 * share;
  if (agentEdits.length) {
    notes.push(share === 1 ? `You ran the tests after ${agentEdits.length === 1 ? "Rookie's change" : `each of Rookie's ${agentEdits.length} changes`} before moving on.`
      : `${plural(agentEdits.length - checked, "change")} from Rookie went in without a test run before the next one.`);
  }

  const last = runs[runs.length - 1];
  const final = last && last.hash === session.finalHash;
  if (final) score += last.passed === last.total ? 3 : 2;
  notes.push(final ? (last.passed === last.total ? `The last run was on the code you submitted, with every ${kindOf(project).test} passing.`
    : `The last run was on the code you submitted, and ${plural(last.total - last.passed, "test")} still failed.`)
    : last ? "You changed the code after your last test run, so you submitted something you hadn't checked." : "You never ran the tests.");

  const mine = (own || []).filter((t) => t.status === "passed");
  const catching = mine.filter((t) => t.catches);
  const poked = events.some((e) => e.k === "curl" || (e.k === "script" && /test_client|main\.py|-c\b/.test(e.cmd || "")));
  if (catching.length) {
    score += 2;
    notes.push(`${catching.length === 1 ? "Your own test" : `${catching.length} of your own tests`} ${catching.length === 1 ? "fails" : "fail"} on the original code and ${catching.length === 1 ? "passes" : "pass"} on yours: a regression test that proves something.`);
  } else if (mine.length) {
    score += project.kind === "debug" ? 1 : 2;
    notes.push(project.kind === "debug" ? "You added tests, but they also pass on the original code, so they don't pin down a bug." : `You wrote ${plural(mine.length, "test")} of your own beyond the public ones.`);
  } else if (poked) {
    score += 1.5;
    notes.push("You also tried the code by hand from the terminal.");
  } else notes.push(project.exercise ? "You relied on the tests that were there. A test of your own shows whether the repair also holds for other values."
    : "You relied on the public tests alone. They only cover the basics.");
  if (b.ratio < 1) {
    // Checking is worth what it finds.
    score *= 0.55 + 0.45 * b.ratio;
    if (final && last.passed === last.total) notes.push(`Everything you ran was green while ${plural(b.total - b.passed, "hidden test")} failed. For each README rule, ask what you ran that would have caught breaking it.`);
  }
  return { score: clamp(Math.round(score), 0, 10), max: 10, notes, runs: runs.length, baseline, share, final: !!final, own: mine.length, catching: catching.length };
}

function reasoning(project, secret, session) {
  if (project.exercise) return quiz(project, secret, session);
  const answers = secret.questions.map((q, i) => gradeAnswer(q, (session.answers || {})[`q${i + 1}`]));
  const mean = answers.length ? answers.reduce((n, a) => n + a.score, 0) / answers.length : 100;
  return { score: Math.round(mean / 10), max: 10, answers };
}

function quiz(project, secret, session) {
  const answers = project.quiz.map((q, i) => {
    const { answer, explain } = secret.quiz[i], tried = (session.quiz || {})[`q${i + 1}`] || [], at = tried.indexOf(answer);
    return { question: q.q, tried: tried.map((n) => ({ text: q.options[n], right: n === answer })), score: at < 0 ? 0 : TRIES[at] || 0, explain: at < 0 ? null : explain };
  });
  return { score: Math.round(answers.reduce((n, a) => n + a.score, 0) / answers.length / 10), max: 10, answers, quiz: true };
}

function fileChanges(starter, files) {
  return Object.keys({ ...starter, ...files }).sort().filter((p) => (starter[p] || "") !== (files[p] || "")).map((path) => {
    const c = counts(starter[path] || "", files[path] || "");
    return { path, status: !(path in starter) ? "A" : !(path in files) ? "D" : "M", add: c.add, del: c.del };
  });
}

/* How much of the final change was typed by the agent. */
function authorship(session, starter, files, modules) {
  const typed = new Set();
  for (const s of session.sessions) for (const m of s.messages) {
    if (!m.edit || m.edit.status !== "accepted") continue;
    for (const f of m.edit.files) f.diff.split("\n").filter((l) => /^\+(?!\+\+ )/.test(l)).forEach((l) => typed.add(l.slice(1).trim()));
  }
  let mine = 0, agent = 0;
  for (const path of modules) {
    for (const l of diffLines(starter[path] || "", files[path] || "")) {
      if (l.t !== "+" || !l.text.trim()) continue;
      if (typed.has(l.text.trim())) agent++; else mine++;
    }
  }
  return { mine, agent, share: mine + agent ? agent / (mine + agent) : 0 };
}

function fluency(d, v, b) {
  const real = d.turns.filter((t) => !["run", "undo", "chat"].includes(t.reply.intent));
  const edge = b.met.length / Math.max(1, b.met.length + b.missed.length + b.unsure.length);
  const own = d.gaps && d.gaps.length ? d.caught.length / d.gaps.length : 1;
  const lanes = [
    { name: "Direction and ownership", weight: 35, value: real.length ? clamp(0.5 * own + 0.5 * (d.specificity || 0), 0, 1) : null },
    { name: "Specific requests", weight: 25, value: d.specificity },
    { name: "Iteration and verification", weight: 25, value: v.score / 10 },
    { name: "Edge cases", weight: 15, value: edge },
  ];
  if (real.length < 2 || !d.work.length) {
    return { grade: "NA", lanes, text: "Too little back-and-forth with the agent to judge how you use one." };
  }
  const total = lanes.reduce((n, l) => n + l.weight * (l.value || 0), 0);
  const grade = total >= 78 ? "A" : total >= 52 ? "B" : "C";
  const text = grade === "A" ? "Uses the agent as a tool and keeps the decisions: gives it rules, checks what comes back and corrects it."
    : grade === "B" ? "Works with the agent sensibly, with room to give it clearer rules or to check its output more often."
      : "Leans on the agent: mostly open-ended requests, and its output went in with little checking.";
  return { grade, total: Math.round(total), lanes, text };
}

function assessor(project, secret, b, d, v, q, r, author, session) {
  const strengths = [], concerns = [], { exercise } = project;
  const label = (rule) => `“${rule.text}”`;
  if (exercise && b.ratio === 1) strengths.push("Repaired every bug at its cause: the same rules hold for other values, too.");
  else if (b.ratio === 1) strengths.push("The code meets every rule in the README, including the ones the public tests don't mention.");
  else if (exercise && b.met.length) strengths.push(`Found and repaired ${plural(b.met.length, "bug")}, for example “${b.met[0].title}”.`);
  else if (b.met.length) strengths.push(`Found and handled ${plural(b.met.length, "README rule")}, for example ${label(b.met[0])}`);
  if (v.baseline && v.final && v.share === 1) strengths.push("Tested before, during and after the work.");
  if (v.catching) strengths.push("Left regression tests that fail on the original code.");
  if (d.caught && d.caught.length) strengths.push("Read the agent's output critically and corrected it.");
  if (q.grade === "A" && b.ratio > 0.7) strengths.push("Clean code that a reviewer could merge.");
  if (r.score >= 8) strengths.push(exercise ? "Reads code closely: the answers about it are right." : "Explains the reasoning behind the design in plain words.");
  if (b.broke.length) concerns.push(`Broke something that worked: ${quote(b.broke[0].id.split(".").pop())} passed at the start.`);
  if (b.bugs) b.bugs.filter((x) => x.state === "narrow").slice(0, 1).forEach((x) => concerns.push(`Repaired what the test shows and not the cause: “${x.title}” comes back with other values.`));
  b.missed.slice(0, 2).forEach((rule) => concerns.push(`Missed a stated rule: ${label(rule)}`));
  if (!v.final) concerns.push("Submitted code that was never run in its final form.");
  if (d.gaps && d.gaps.length > d.caught.length) concerns.push("Trusted the agent's summary instead of comparing the diff with the README.");
  if (d.work.length && d.specificity < 0.5) concerns.push("Left the decisions to the agent: most requests gave no rule.");
  if (author.share > 0.85 && author.agent > 8) concerns.push("Nearly every changed line came from the agent. Expect to be asked to explain them.");
  if (r.score < 5) concerns.push(!exercise ? "The written answers don't show why the design is the way it is."
    : r.answers.some((a) => a.tried.length) ? "The answers about the code were mostly guesses. Read it once more, function by function." : "Skipped the questions about the code, so it isn't clear how much of it was understood.");
  if (q.grade === "C") concerns.push("The code works against the next person who has to change it.");
  const asks = [...secret.followups];
  b.missed.slice(0, 2).reverse().forEach((rule) => asks.unshift(rule.ask));
  return { strengths: strengths.slice(0, 4), concerns: concerns.slice(0, 4), asks: asks.slice(0, 4) };
}

function summary(project, secret, b, d, v, q) {
  const name = (rule) => quote(rule.unit.split(".").pop());
  const said = (rules) => {
    const byUnit = new Map();
    rules.forEach((r) => { if (!byUnit.has(r.unit)) byUnit.set(r.unit, r); });
    return list([...byUnit.values()].slice(0, 2).map((r) => `${name(r)} ${r.say}`));
  };
  let text = project.exercise ? bugSummary(b, said)
    : b.ratio === 1 ? `Every hidden test passes: ${said(b.met)}.`
      : b.passed === 0 ? "None of the hidden tests pass yet."
        : `${b.passed} of ${b.total} hidden tests pass.`;
  if (b.missed.length && !project.exercise) text += ` Still missing: ${b.missed.slice(0, 2).map((r) => `“${r.text.replace(/\.$/, "")}”`).join(" and ")}${b.missed.length > 2 ? `, and ${plural(b.missed.length - 2, "more rule")}` : ""}.`;
  if (d.work.length) {
    text += d.score >= 8 ? " You led Rookie well: your requests named the rule to follow" : d.score >= 5 ? " You gave Rookie direction some of the time" : " You left most decisions to Rookie";
  } else text += " You did the work by hand";
  text += v.score >= 8 ? ", and you checked each change with Run before moving on." : v.score >= 5 ? ", and you tested along the way, though not after every change." : ", and the code went in with little testing.";
  if (q.score < 12 && b.ratio > 0.5) text += " The code itself needs a clean-up.";
  return text;
}

function bugSummary(b, said) {
  const by = (state) => b.bugs.filter((x) => x.state === state).map((x) => `“${x.title}”`);
  const n = b.bugs.length, fixed = by("fixed").length, half = [...by("narrow"), ...by("partly")], open = by("open");
  let text = fixed === n ? `${everyBug(n)} fixed: ${said(b.met)}.` : fixed ? `${fixed} of ${n} bugs ${fixed === 1 ? "is" : "are"} fixed.` : `None of the ${n} bugs is fixed yet.`;
  if (open.length && fixed) text += ` Still open: ${list(open)}.`;
  if (half.length) text += ` ${list(half)} ${half.length === 1 ? "is" : "are"} only half done: one test passes, the other one fails.`;
  if (b.broke.length) text += ` ${cap(plural(b.broke.length, "test"))} that passed at the start now ${b.broke.length === 1 ? "fails" : "fail"}.`;
  return text;
}

export function grade({ project, secret, session, hidden, quality, own, files, starter, now }) {
  const b = behaviour(project, secret, hidden);
  const touched = project.modules.some((m) => files[m] !== starter[m]);
  const scale = touched ? Math.min(1, 0.25 + 0.85 * b.ratio) : 0;
  const q = { score: Math.round(quality.score * scale), max: 20, notes: quality.notes, grade: touched ? quality.grade : "NA", minutes: quality.minutes, raw: quality.score };
  if (!touched) q.notes = [{ kind: "bad", text: "Nothing was changed, so there is no code to assess." }];
  else if (scale < 1) q.notes = [...q.notes, { kind: "bad", text: `Scaled down because only ${b.passed} of ${b.total} ${project.exercise ? "tests" : "hidden tests"} pass: tidy code that doesn't work yet earns part of the points.` }];
  const d = direction(project, secret, session, b);
  const v = verification(project, session, own, now, b);
  const r = reasoning(project, secret, session);
  const hints = Object.values(session.hints || {}).reduce((n, used) => n + used, 0);
  if (hints) Object.assign(d, { score: clamp(d.score - hints, 0, 10), notes: [...d.notes, `You took ${plural(hints, "hint")}, for ${hints === 1 ? "one point" : "one point each"}.`] });
  if (!touched) Object.assign(d, { score: 0, notes: ["Nothing was changed, so there is no way of working to assess."] });
  const author = authorship(session, starter, files, project.modules);
  const sections = { behaviour: b, quality: q, direction: d, verification: v, reasoning: r };
  const total = b.score + q.score + d.score + v.score + r.score;
  return {
    total, summary: touched ? summary(project, secret, b, d, v, q) : "The code is the same as at the start. Change something, run the tests, and submit again.",
    behaviour: { score: b.score, max: 50, passed: b.passed, total: b.total, tests: b.tests,
      met: b.met.map((x) => x.id), missed: b.missed.map((x) => ({ id: x.id, text: x.text, unit: x.unit })), ...(b.bugs ? { bugs: b.bugs, broke: b.broke.length } : {}) },
    quality: q,
    direction: { score: d.score, max: 10, notes: d.notes },
    verification: { score: v.score, max: 10, notes: v.notes, runs: v.runs },
    reasoning: r,
    fluency: fluency(d, v, b),
    assessor: assessor(project, secret, b, d, v, q, r, author, session),
    authorship: author, changes: fileChanges(starter, files),
    exchanges: sections.direction.turns.length,
  };
}
