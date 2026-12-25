/* "Rookie", the coding agent inside a project or an exercise.
 *
 * Rookie is limited on purpose. It does exactly what it is told: name a
 * function and the README rule it should follow, and it makes that change.
 * Name only the function and it writes something plausible that may ignore a
 * rule. Ask for "a fix" and it asks what you mean. It never says that a change
 * is right, only what it did: checking is your job, and part of the grade.
 *
 * Everything runs in the page from the templates in its files, no AI service
 * involved. respond() is pure; the workspace applies the edits.
 */
import { render, mentions } from "./template.js";
import { merge3 } from "./diff.js";
import { findFunction, outline, addImport, lineOf, replaceLines } from "./code.js";
import { Likeness, specific } from "./likeness.js";
import glossary from "./glossary.js";
import { kindOf } from "./kinds.js";

export const NAME = "Rookie";

/* Function names that are also everyday words: only count them when the
 * message makes clear that code is meant. */
const COMMON = new Set(("add all allow apply at block book build buy cancel candidates captures check checkout clear close collect conditions " +
  "connect convert count create current delete divide dollars drop edit evaluate fee fetch find follow follows fund get guess handle insert " +
  "invoice item items leave list lists load match merge move neighbors next normalize open parse pay plan play position post prepare process " +
  "query quote rank ranking read receipt recommend record redirect register remind remove rename render repair report request requested reserve " +
  "reset resolve result results reveal review run sales save score send set settle show snapshot split start stats status stop submit sum " +
  "summary sweep take tick total totals transfer undo update validate value view watch winner won write").split(" "));

const MODULES = new Set(("abc array ast asyncio base64 bisect calendar collections concurrent contextlib copy csv dataclasses datetime decimal difflib email " +
  "enum errno fractions functools glob gzip hashlib heapq hmac html http inspect io ipaddress itertools json locale logging math mimetypes operator " +
  "os pathlib pickle pprint pytest queue random re secrets shutil signal socket sqlite3 statistics string struct subprocess sys tempfile textwrap " +
  "threading time timeit traceback types typing unicodedata unittest urllib uuid warnings weakref xml zipfile zlib zoneinfo").split(" "));

const VERB = "implement|write|fix|change|update|make|add|rewrite|refactor|finish|complete|build|create|correct|repair|edit|code|do|handle|start with|work on|adjust|modify|patch";
const ORDER = new RegExp(`\\b(${VERB})\\b`, "i");
const POLITE = /^\s*(please|pls|hey|hi|hello|ok(ay)?|now|next|then|also|and|so|great|good|thanks?( you)?|cool|perfect|rookie|can you|could you|would you|will you|i want( you)? to|i'd like( you)? to|i need( you)? to|we need to|let's|lets|go ahead and|you should|you need to|just|first|finally)\b[\s,.!:;-]*/i;

const quote = (s) => "`" + s + "`";
const list = (parts) => (parts.length < 2 ? parts[0] || ""
  : `${parts.slice(0, -1).join(", ")}${parts.length > 2 || parts.some((p) => p.includes(",")) ? "," : ""} and ${parts[parts.length - 1]}`);
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const replaceFunction = (text, name, body) => {
  const at = findFunction(text, name);
  return at ? replaceLines(text, at.start, at.end, body) : text;
};
const spansOf = (msg) => [...msg.matchAll(/`([^`]+)`/g)].map((m) => m[1]);

export function freshMemory(project) {
  return { units: project.kind === "build" ? [] : project.units.map((u) => u.id), flags: {}, told: [], pending: null, vague: 0 };
}

/* People also write "don’t", "deepcopy" and "someone else". */
const plain = (text) => text.replace(/[‘’]/g, "'").replace(/\bdeep_?cop/gi, "deep cop").replace(/\bsomeone\b/gi, "somebody");
const compiled = {};
const matches = (source, text) => (compiled[source] = compiled[source] || new RegExp(source.replace(/someone/g, "somebody"), "i")).test(text);

/* The sentences that say something in particular. */
const sentences = (text) => text.split(/(?<=[.;!?])\s+|\n+/).filter(specific);
const squeeze = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/* Does the text state this rule? A pattern with several parts needs all of them. */
export function told(rule, text) {
  const words = plain(text);
  return rule.match.some((alt) => [].concat(alt).every((part) => matches(part, words)));
}

export class Agent {
  constructor(project, secret, memory) {
    this.project = project;
    this.kind = kindOf(project);
    this.rules = secret.rules;
    this.fixture = secret.fixture || { imports: [], setup: "" };
    this.templates = secret.templates;
    this.units = project.units;
    this.memory = memory || freshMemory(project);
    const last = this.units.map((u) => u.id.split(".").pop());
    this.labels = Object.fromEntries(this.units.map((u, i) =>
      [u.id, last.filter((n) => n === last[i]).length > 1 ? u.id : last[i]]));
    this.fileOf = Object.fromEntries(this.units.map((u) => [u.id, u.file || this.findFile(u.id)]));
    this.reach = this.findReach();
    this.likeness = new Likeness(this.rules);
    // The README says what the code should do. These say what happened, or what the task is.
    this.stories = project.files.filter((f) => f.path.endsWith(".md") && f.path !== "README.md").map((f) => ({ path: f.path, text: squeeze(f.text) }));
  }

  /* A message without the sentences that were copied from a report, and the
   * file they come from. A symptom is no diagnosis, so it is no order either. */
  ownWords(msg) {
    const source = (part) => {
      const text = squeeze(part);
      return text.split(" ").length >= 5 && this.stories.find((s) => s.text.includes(text));
    };
    const whole = source(msg);
    if (whole) return { text: "", copied: whole.path };
    const parts = msg.split(/(?<=[.;:!?])\s+|\n+/), story = parts.map(source).find(Boolean);
    if (!story) return { text: msg, copied: null };
    return { text: parts.filter((part) => !story.text.includes(squeeze(part))).join("\n"), copied: story.path };
  }

  /* Which functions each rule touches. One lock can matter to three of them. */
  findReach() {
    const all = this.units.map((u) => u.id), on = Object.fromEntries(this.rules.map((r) => [r.id, "on"]));
    const bodies = (flags) => {
      const text = Object.fromEntries(Object.entries(this.templates).map(([path, nodes]) => [path, render(nodes, all, flags)]));
      return Object.fromEntries(all.map((u) => [u, (findFunction(text[this.fileOf[u]], u) || {}).text]));
    };
    const full = bodies(on);
    return Object.fromEntries(this.rules.map((r) => {
      const without = bodies({ ...on, [r.id]: "off" });
      return [r.id, new Set([r.unit, ...all.filter((u) => full[u] !== without[u])])];
    }));
  }

  touches(rule, units) { return units.some((u) => this.reach[rule.id].has(u)); }

  findFile(unit) {
    for (const [path, nodes] of Object.entries(this.templates)) {
      if (mentions(nodes).units.has(unit) || findFunction(render(nodes, this.units.map((u) => u.id), {}), unit)) return path;
    }
    return Object.keys(this.templates)[0];
  }

  label(unit) { return quote(this.labels[unit]); }
  rulesOf(unit) { return this.rules.filter((r) => r.unit === unit); }
  written(unit) { return this.memory.units.includes(unit); }
  state(rule) { return this.memory.flags[rule.id] || "off"; }

  /* ---------------------------------------------------- reading a message */

  /* The functions whose name is in the text. */
  namedIn(text) {
    const code = spansOf(text).join(" ");
    const found = this.units.filter((u) => {
      if (u.id.includes(".") && new RegExp(`${escapeRe(u.id)}\\b`).test(text)) return true;
      const name = u.id.split(".").pop();
      const word = new RegExp(`(^|[^\\w.])${escapeRe(name)}\\b`, "i");
      if (!COMMON.has(name)) return word.test(text);
      return word.test(" " + code) || new RegExp(`\\b${escapeRe(name)}\\s*\\(|\\b(what|how|why) (does|should) ${escapeRe(name)}\\b|\\b(${VERB}|explain|describe)\\s+(the\\s+)?${escapeRe(name)}\\b(?!\\s+(the|a|an|to|for|that|this|all|in|and|it)\\b)|\\b${escapeRe(name)}\\s+(function|method)\\b|(function|method)\\s+${escapeRe(name)}\\b`, "i").test(text);
    });
    // "SlidingWindow.check" also contains "check": keep the class that was named.
    const className = (u) => u.id.includes(".") && (text.toLowerCase().includes(u.id.split(".")[0].toLowerCase()) || this.describes(u, text));
    const twin = (u) => found.some((o) => o !== u && u.id.includes(".") && o.id.endsWith("." + u.id.split(".")[1]) && className(o));
    return found.filter((u) => className(u) || !twin(u)).map((u) => u.id);
  }

  /* Is it certainly the function that is meant, and not a word like "recommend"? */
  asCode(unit, text) {
    const name = unit.split(".").pop();
    return name.includes("_") || (unit !== name && text.includes(unit)) || spansOf(text).some((s) => new RegExp(`\\b${escapeRe(name)}\\b`).test(s)) ||
      new RegExp(`\\b${escapeRe(name)}(\\(|\\s+(function|method)\\b)|(function|method)\\s+${escapeRe(name)}\\b`).test(text);
  }

  describes(unit, text) { const words = plain(text); return unit.match.some((m) => matches(m, words)); }

  /* The name of a function says nothing about its rules, whatever words are in it. */
  prose(text) {
    return this.units.reduce((t, u) => t.split(u.id).join(" ").split(u.id.split(".").pop() + "`").join(" "), text);
  }

  /* The rules out of `among` that a text states: by a pattern, or in a sentence
   * that is much like the ones people use for a rule. If a sentence is very
   * much like one rule, a pattern of another one matched it by chance. */
  given(msg, among = this.rules, least = 0.42) {
    const parts = sentences(msg), rules = new Set(), chance = new Set();
    for (const part of parts) {
      const ranked = this.likeness.rank(this.prose(part)), best = ranked[0].score;
      const sure = among.filter((r) => told(r, part));
      const weak = (r) => best >= 0.6 && ranked.find((e) => e.rule === r).score < 0.4 * best;
      sure.forEach((r) => (weak(r) ? chance : rules).add(r));
      const like = [];
      if (!sure.length || best >= 0.6) like.push(this.likeness.clear(ranked, among, least));
      // Of a sentence that states a rule, a part can state another one.
      if (sure.length) part.split(/[,;]\s+|\s+and\s+/).filter((c) => !sure.some((r) => told(r, c))).forEach((c) => like.push(this.likeness.clear(this.likeness.rank(this.prose(c)), among, 0.5)));
      like.forEach((r) => r && rules.add(r));
    }
    // A pattern with several parts can need more than one sentence.
    const text = parts.join("\n");
    return among.filter((r) => rules.has(r) || (told(r, text) && !chance.has(r)));
  }

  /* Which functions and rules a message is about. A function that is named gets
   * every rule the message has for it. Whatever else is meant has to stand in a
   * sentence of its own: "`is_redirect` follows only 301, 302 and 303" is no
   * order to change what a 303 does to the method. */
  read(msg, also = []) {
    const own = this.ownWords(msg), text = own.text.replace(/```[\s\S]*?```/g, " ");
    let named = this.namedIn(own.text);
    const mine = this.given(text, this.rules.filter((r) => this.touches(r, named)), 0.33);
    // "Never recommend movies that aren't available" states a rule, but not one of `recommend`.
    if (!mine.length && !named.some((u) => this.asCode(u, msg)) && this.given(text).length) named = [];
    const units = new Set(named), rules = new Set(mine);
    for (const sentence of sentences(text)) {
      if (named.length && (this.namedIn(sentence).length || mine.some((r) => told(r, sentence)))) continue;
      const described = this.units.filter((u) => this.describes(u, sentence)).map((u) => u.id);
      const given = this.given(sentence);
      this.clearest(given, sentence, given.filter((r) => this.touches(r, [...described, ...also]))).forEach((r) => rules.add(r));
      if (!given.length && (!named.length || ORDER.test(sentence))) described.forEach((u) => units.add(u));
    }
    // Patterns with several parts may be spread over sentences.
    if (!rules.size) this.given(text, this.rules.filter((r) => !units.size || this.touches(r, [...units, ...also]))).forEach((r) => rules.add(r));
    rules.forEach((r) => { if (!this.touches(r, [...units])) units.add(r.unit); });
    return { units: this.units.map((u) => u.id).filter((u) => units.has(u)), rules: this.rules.filter((r) => rules.has(r)), copied: own.copied };
  }

  /* A sentence close to one rule isn't also about another function's rule that
   * only shares a number or a word with it. Rules that fit what the sentence is
   * about have an advantage. */
  clearest(rules, sentence, fitting) {
    if (rules.length < 2) return rules;
    const score = new Map(rules.map((r) => [r, this.closeness(r, sentence).score * (fitting.includes(r) ? 1.5 : 1)]));
    const best = rules.reduce((a, b) => (score.get(b) > score.get(a) ? b : a));
    return (fitting.includes(best) ? fitting : rules).filter((r) => r.unit === best.unit || score.get(r) * 1.6 > score.get(best));
  }

  isQuestion(msg) {
    const core = this.core(msg);
    const [, asked, next = "the"] = core.match(/^(explain|describe|tell me|walk me|summari[sz]e|teach|show me|what'?s|help me understand|review|audit|look over|verify)\b(?:\s+([\w']+))?/i) || [];
    // "summarize only needs one loop" is about the function with that name.
    const isName = asked && this.units.some((u) => u.id.split(".").pop() === asked.toLowerCase()) && !/^(the|this|that|it|my|your|an?|all|what|how|why)$/i.test(next);
    if (asked && !isName) return true;
    const asks = /^(what|why|how|where|which|who|is|are|was|were|does|do(?!\s+(not|the|it|this|that|all|everything|n't)\b)|did|should|has|have|am)\b/i.test(core);
    if (/^do the\b.*\?\s*$/i.test(core) && core.split(/\s+/).length > 7) return true;
    const order = new RegExp(`^(${VERB}|replace|rename|remove|delete|run|use|undo)\\b`, "i").test(core);
    if (/\?\s*$/.test(msg)) return asks || !order;
    // "May it use floats? The amounts are large." is a question, "Is it sorted? If not, sort it." isn't.
    const starts = asks || (!order && /^[^.!?\n]*\?(\s|$)/.test(core.replace(/`[^`]*`/g, "x")));
    return starts && !/[.;,?]\s+(so\s+|then\s+|if not,?\s+)?(please\s+)?(make|change|implement|fix|add|use|do|write|sort)\b|\?\s+if (not|it (isn't|doesn't))\b/i.test(core);
  }

  core(msg) {
    let text = msg.trim();
    for (let i = 0; i < 4 && POLITE.test(text); i++) text = text.replace(POLITE, "");
    return text;
  }

  /* ------------------------------------------------------------ the reply */
  respond(message, ctx) {
    const msg = message.trim().replace(/(\w)[‘’](\w)/g, "$1'$2");
    const core = this.core(msg);
    const question = this.isQuestion(msg);
    // Answers to a plan's questions may be about any function in the plan.
    const read = this.read(msg, ctx.mode === "plan" && this.memory.pending ? this.memory.pending.units : []);
    const units = read.units, rules = question ? [] : read.rules;
    const base = { units, told: rules.map((r) => r.id), tools: [], naive: [], bait: [] };
    const say = (intent, text, more = {}) => ({ ...base, intent, text, ...more });

    if (!core) return say("chat", "Yes? Tell me which function to change and the rule it should follow.");
    if (/^(undo|revert|roll ?back|restore|take (that|it) back)\b/i.test(core) && core.length < 60) return say("undo", "", { undo: true });
    if (/^(run|re-?run|execute|check|try|launch)\b.{0,24}\b(tests?|suite|it|again|unittest)\b/i.test(core) || /^(run|test it|run them)\W*$/i.test(core)) {
      return ctx.mode === "ask"
        ? say("chat", "I can't run anything in Ask mode. Click Run, or switch me to Agent.")
        : say("run", `Running the ${this.kind.test}s.`, { run: true });
    }
    if (question || ctx.mode === "ask") {
      if (ctx.mode === "ask" && !question && (rules.length || units.length || new RegExp(`^(${VERB}|replace|rename|remove|delete)\\b`, "i").test(core))) {
        return say("blocked", "I'm in Ask mode, so I can talk about code but not change it. Switch to Agent for the edit.");
      }
      return say("question", ...this.answer(msg, units, ctx));
    }

    if (ctx.mode === "plan") return this.plan(msg, core, units, rules, say, ctx);

    const test = this.writeTest(msg, core, rules, say, ctx);
    if (test) return test;
    const literal = this.literal(msg, core, units, say, ctx);
    if (literal) return literal;

    if (/^(yes|yep|yeah|sure|go|go ahead|go for it|do it|do that|do so|start|proceed|sounds good|looks good|continue|carry on|carry out|exactly|correct|right|approved?|ship it)\b/i.test(core) && core.split(/\s+/).length < 8 && !units.length && !rules.length) {
      const p = this.memory.pending;
      if (!p && /good|correct|right|exactly|sure/i.test(core)) return say("chat", "Good. What's next?");
      if (!p) return say("vague", "Go ahead with what? Tell me the function and the rule.", { vague: true });
      this.memory.pending = null;
      return this.change(p.units, this.rules.filter((r) => p.told.includes(r.id)), say, ctx);
    }
    if (/^(hi|hello|hey|yo|thanks|thank you|thx|cool|nice|great|good job|ok|okay)\b/i.test(msg) && msg.length < 30 && !units.length) {
      return say("chat", "Ready when you are. Name a function and the rule it should follow.");
    }

    const everything = /\b(everything|all (of )?(the )?(functions?|methods?|stubs?|classes|rules|bugs|todos?)|whole (file|thing|project|module)|entire|the rest|remaining|each function)\b/i.test(core);
    if (units.length || rules.length) return this.change(units, rules, say, ctx);
    if (read.copied) return this.pushBack(say, ctx, everything, read.copied);
    if (everything && this.project.kind === "build") {
      const left = this.units.map((u) => u.id).filter((u) => !this.written(u));
      if (left.length) return this.change(left, [], say, ctx);
    }
    return this.pushBack(say, ctx, everything);
  }

  pushBack(say, ctx, everything, copied) {
    this.memory.vague++;
    if (copied) {
      return say("vague", copied === "OVERVIEW.md"
        ? `That's the task from ${quote(copied)}, and too much for me at once. Tell me one function, and the rule from the README that it should follow.`
        : `That's from ${quote(copied)}. It says what people noticed, not what the code does wrong. Find the function behind it, then tell me what it should do instead.`, { vague: true });
    }
    const left = this.units.map((u) => u.id).filter((u) => !this.written(u));
    if (this.project.kind === "build" && this.memory.vague >= 2 && left.length) return this.change(left, [], say, ctx, true);
    const failing = (ctx.lastRun ? ctx.lastRun.tests : []).filter((t) => t.status === "failed" || t.status === "error");
    const where = failing.length ? ` In the last run ${quote(failing[0].name)} failed first.` : "";
    const names = list(this.units.slice(0, 3).map((u) => this.label(u.id)));
    const text = everything || this.project.kind === "debug"
      ? `That's too broad for me. I change one thing at a time: tell me which function, what it does wrong and what it should do instead.${where} The functions here include ${names}.`
      : `I need more than that. Which function should I write (${names}…), and which rule from the README should it follow?${where}`;
    return say("vague", text, { vague: true });
  }

  /* --------------------------------------------------------- making edits */
  change(units, rules, say, ctx, all = false) {
    const wanted = [...new Set([...units, ...rules.filter((r) => !this.touches(r, units)).map((r) => r.unit)])];
    const ids = this.units.map((u) => u.id).filter((u) => wanted.includes(u));
    this.memory.told = [...new Set([...this.memory.told, ...rules.map((r) => r.id)])];
    // Rules given earlier in the conversation still count for these functions.
    const known = this.rules.filter((r) => this.touches(r, ids) && this.memory.told.includes(r.id));

    // Two functions share a bare name and the message didn't say which class.
    if (!rules.length && ids.length > 1 && !all) {
      const short = ids[0].split(".").pop();
      if (ids.every((u) => u.split(".").pop() === short) && !ids.some((u) => (ctx.message || "").includes(u.split(".")[0]))) {
        return say("vague", `There's more than one ${quote(short)}: ${list(ids.map(quote))}. Which one?`, { vague: true });
      }
    }

    const fresh = ids.filter((u) => !this.written(u));
    const turnOn = known.filter((r) => this.state(r) !== "on");
    let bait = [];
    if (!fresh.length && !turnOn.length) {
      if (rules.length) {
        const r = rules[0];
        const change = this.build(ids, [], [], ctx);
        if (!change.files) {
          return say("done", `${this.label(ids[0])} already ${r.say}. I didn't change anything.`, { tools: this.reads(ids) });
        }
      }
      bait = this.rules.filter((r) => ids.includes(r.unit) && r.bait && this.state(r) === "off").slice(0, 1);
      if (!bait.length) return say("vague", this.describeAndAsk(ids, ctx), { vague: true, tools: this.reads(ids) });
    }

    const change = this.build(ids, turnOn, bait, ctx);
    if (!change.files) {
      return say("done", `Your code already does that, so there's nothing to change in ${list(ids.map((u) => this.label(u)))}.`, { tools: this.reads(ids) });
    }
    const naive = this.rules.filter((r) => fresh.includes(r.unit) && !known.includes(r));
    const intro = fresh.length
      ? `I'll write ${list(fresh.map((u) => this.label(u)))}${known.length && fresh.length < 2 ? ` so that it ${list(known.slice(0, 3).map((r) => r.say))}` : ""}.`
      : bait.length ? `I'll look at ${list(ids.map((u) => this.label(u)))} and fix what I find.`
        : `I'll change ${list(ids.map((u) => this.label(u)))} so that ${ids.length > 1 ? "they follow what you said" : `it ${list(turnOn.slice(0, 3).map((r) => r.say))}`}.`;
    const clash = change.rewrote.length
      ? `\n\nYou had changed ${list(change.rewrote.map((u) => this.label(u)))} yourself. My version replaces yours.` : "";
    return say("edit", intro.replace(" so that it .", "."), {
      told: rules.map((r) => r.id), naive: naive.map((r) => r.id), bait: bait.map((r) => r.id),
      tools: [...this.reads(ids), ...Object.keys(change.files).map((path) => ({ kind: "edit", path }))],
      edit: { files: change.files, memory: change.memory },
      done: this.doneText(ids, fresh, turnOn, bait) + clash,
    });
  }

  reads(units) {
    return [...new Set(units.map((u) => this.fileOf[u]))].filter(Boolean).map((path) => ({ kind: "read", path }));
  }

  build(units, on, bait, ctx) {
    const next = { units: [...new Set([...this.memory.units, ...units])], flags: { ...this.memory.flags } };
    on.forEach((r) => { next.flags[r.id] = "on"; });
    bait.forEach((r) => { next.flags[r.id] = "bait"; });
    const files = {}, rewrote = [];
    for (const [path, nodes] of Object.entries(this.templates)) {
      const base = render(nodes, this.memory.units, this.memory.flags);
      const theirs = render(nodes, next.units, next.flags);
      const mine = ctx.files[path] === undefined ? base : ctx.files[path];
      if (base === theirs) continue;
      let merged = merge3(base, mine, theirs);
      if (merged.clashes) {
        // Half of one version and half of another rarely works, so where the
        // learner edited the same function, it is replaced as a whole.
        let from = base, to = mine;
        for (const { id } of this.units) {
          const want = findFunction(theirs, id), had = findFunction(base, id), has = findFunction(mine, id);
          if (!want || !had || !has || want.text === had.text) continue;
          from = replaceFunction(from, id, want.text);
          to = replaceFunction(to, id, want.text);
          if (has.text.trim() !== had.text.trim() && !/raise NotImplementedError/.test(has.text)) rewrote.push(id);
        }
        merged = merge3(from, to, theirs);
      }
      if (merged.text.trimEnd() !== mine.trimEnd()) files[path] = merged.text;
    }
    return { files: Object.keys(files).length ? files : null, rewrote, memory: next };
  }

  /* What a function now does, in the same flat tone whether or not somebody
   * asked for it. Comparing this with the README is up to the reader. */
  doneText(ids, fresh, turnOn, bait) {
    const parts = [];
    for (const u of ids) {
      const phrases = fresh.includes(u)
        ? [...this.rulesOf(u).map((r) => (this.memory.told.includes(r.id) ? r.say : r.naive)), ...this.borrowed(u, this.memory.told)]
        : [...turnOn.filter((r) => r.unit === u).map((r) => r.say), ...this.borrowed(u, turnOn.map((r) => r.id)), ...bait.filter((r) => r.unit === u).map((r) => r.bait)];
      if (phrases.length) parts.push(`${this.label(u)} now ${list(phrases)}.`);
      else if (fresh.includes(u)) parts.push(`${this.label(u)} is written: it ${this.units.find((x) => x.id === u).about}.`);
    }
    if (!parts.length && turnOn.length) parts.push(`${list(ids.map((u) => this.label(u)))} now ${list(turnOn.map((r) => r.say))}.`);
    return parts.length > 1
      ? `Done:\n\n${parts.map((p) => `- ${p}`).join("\n")}\n\nClick Run to check it.`
      : `Done: ${parts[0] || "the change is in."} Click Run to check it.`;
  }

  behaviour(unit) {
    const own = this.rulesOf(unit).map((r) => (this.state(r) === "on" ? r.say : this.state(r) === "bait" ? r.bait : r.naive));
    return [...own, ...this.borrowed(unit, this.rules.filter((r) => this.state(r) === "on").map((r) => r.id))];
  }

  /* What a function does because of rules that belong to another one. */
  borrowed(unit, ids) {
    return this.rules.filter((r) => r.unit !== unit && ids.includes(r.id) && this.reach[r.id].has(unit)).map((r) => r.say);
  }

  describeAndAsk(ids, ctx) {
    const u = ids[0];
    if (this.edited(u, ctx)) return `You've changed ${this.label(u)} yourself, so I won't guess. Tell me what it should do differently.`;
    const now = this.behaviour(u);
    return `I read ${this.label(u)}. It ${this.units.find((x) => x.id === u).about}.${now.length ? ` Right now it ${list(now)}.` : ""} ` +
      "Which part is wrong, and what should it do instead?";
  }

  /* Has the learner changed this function since the agent last knew it? */
  edited(unit, ctx) {
    const path = this.fileOf[unit];
    const mine = findFunction(ctx.files[path] || "", unit);
    const known = findFunction(render(this.templates[path], this.memory.units, this.memory.flags), unit);
    return !mine || !known || mine.text.trim() !== known.text.trim();
  }

  /* ------------------------------------------------------------ plan mode */
  plan(msg, core, units, rules, say, ctx) {
    const p = this.memory.pending || { units: [], told: [] };
    const go = /^(yes|go|go ahead|do it|start|proceed|sounds good|looks good|approved?)\b/i.test(core) && core.length < 40;
    if (go && p.units.length) return say("plan", "The plan is ready. Switch me to Agent and say “go”, and I'll carry it out.");
    this.memory.told = [...new Set([...this.memory.told, ...rules.map((r) => r.id)])];
    let scope = [...new Set([...p.units, ...units, ...rules.map((r) => r.unit)])];
    if (!scope.length) scope = this.units.map((u) => u.id).filter((u) => this.project.kind === "debug" || !this.written(u)).slice(0, 4);
    scope = this.units.map((u) => u.id).filter((u) => scope.includes(u));
    if (!scope.length) return say("plan", "Everything is written already. Tell me what should change.");
    const have = this.memory.told;
    this.memory.pending = { units: scope, told: have.slice() };
    const steps = scope.map((u, i) => {
      const given = this.rulesOf(u).filter((r) => have.includes(r.id));
      return `${i + 1}. ${this.label(u)}: ${given.length ? list(given.map((r) => r.say)) : this.units.find((x) => x.id === u).about}`;
    });
    const open = this.rules.filter((r) => scope.includes(r.unit) && !have.includes(r.id) && this.state(r) !== "on").slice(0, 4);
    const asks = open.length
      ? `\n\n**Questions before I start**\n\n${open.map((r) => `- ${r.ask}`).join("\n")}\n\nThe README should have the answers. Give me the rule for each, and I'll add it to the plan.`
      : "\n\nThat covers every rule I know how to ask about. Switch me to Agent and say “go”.";
    return say("plan", `**Plan**\n\n${steps.join("\n")}${asks}`, { tools: this.reads(scope) });
  }

  /* ------------------------------------------------------------ questions */
  answer(msg, units, ctx) {
    // "What is a generator?" is about Python, unless the README has a word for it.
    const idea = (msg.match(/^\W*(?:what(?:'s| is| are| does)|explain|define|describe|tell me about)\s+(?:an?\s+|the\s+)?((?:[\w-]+\s+){0,2}[\w-]+?)(?:\s+(?:mean|in python))?\s*[?.!]*\s*$/i) || [])[1];
    if (idea && !this.namedIn(msg).length) {
      const readme = new Set(stems(this.project.files.find((f) => f.path === "README.md").text));
      const found = !stems(idea).some((w) => readme.has(w)) && glossary.find(([re]) => re.test(idea.toLowerCase()));
      if (found) return [found[1], {}];
    }
    const failing = (ctx.lastRun ? ctx.lastRun.tests : []).filter((t) => t.status === "failed" || t.status === "error");
    if (/\b(fail\w*|broken|red|error|traceback|not pass\w*|pass)\b/i.test(msg) && /\btests?\b|\bfail|\berror|traceback/i.test(msg)) {
      if (!ctx.lastRun) return ["No tests have run yet, so I can't say. Click Run, or tell me to run them.", {}];
      if (!failing.length) return [`All ${ctx.lastRun.tests.length} ${this.kind.test}s passed in the last run. ${this.kind.beyond}`, {}];
      const named = failing.filter((t) => msg.includes(t.name));
      const rows = (named.length ? named : failing).slice(0, 3).map((t) => {
        const at = (t.frames || []).slice(-1)[0];
        return `- ${quote(t.name)}${at ? ` at ${quote(`${at.file}:${at.line}`)}` : ""}: ${quote((t.message || "").split("\n")[0].slice(0, 160))}`;
      });
      return [`${failing.length} of ${ctx.lastRun.tests.length} failed in the last run:\n\n${rows.join("\n")}\n\nThat's what went wrong, not why. Compare the first one with the README, then tell me what to change.`, {}];
    }
    if (/\b(review|audit|correct|right|good enough|bugs?|wrong|follow the readme|ready to submit|done)\b/i.test(msg) && !units.length && /\b(code|it|this|that|solution|everything|bugs?|i)\b/i.test(msg)
      && !this.search(msg, 3.2)) {
      return ["I can't judge that. I do what I'm told, and I don't know if it's right. Take the README rules one at a time, ask me what a function does right now, and compare.", {}];
    }
    const asksRule = /\b(readme|spec|should|supposed|rules?|must|need|needs|have to|has to|allowed|required?)\b/i.test(msg);
    if (asksRule) {
      const best = this.bestRule(msg, units);
      if (best) return [`The rule for ${this.label(best.unit)} in the README:\n\n> ${best.text}`, { tools: [{ kind: "read", path: "README.md" }] }];
    }
    if (units.length && !asksRule) return this.explain(units[0], ctx);

    const other = this.anyFunction(msg, ctx);
    if (other && !asksRule) return this.outlineOf(other, ctx);
    const strong = this.search(msg, 3.2);
    const concept = glossary.find(([re]) => re.test(msg.toLowerCase()));
    if (strong && (asksRule || !concept)) return this.cite(strong);
    if (concept) return [concept[1], {}];
    const weak = this.search(msg, 1.8);
    if (weak) return this.cite(weak);
    if (units.length) return this.explain(units[0], ctx);
    return [`I don't know. I can explain a function in this ${this.kind.word}, look something up in the README, or explain a Python idea such as locks, copies or rounding.`, {}];
  }

  /* The rule a "should it...?" question is about: the one that covers most of
   * the question's words, unless a README passage covers clearly more. */
  bestRule(msg, units) {
    const pool = units.length ? this.rules.filter((r) => units.includes(r.unit)) : this.rules;
    const wanted = [...new Set(stems(msg))].filter((w) => !units.some((u) => u.toLowerCase().includes(w)));
    if (!wanted.length) return null;
    let best = null, top = 0, cover = 0;
    for (const r of pool) {
      const { score, found } = this.closeness(r, msg, wanted);
      if (score > top) { top = score; best = r; cover = found; }
    }
    const passage = this.search(msg, 1.8);
    const reach = passage ? wanted.filter((w) => passage.stems.has(w)).length / wanted.length : 0;
    return best && top >= 1.2 && cover + 0.15 >= reach ? best : null;
  }

  /* How well a message fits one rule. Words few rules use count for more. */
  closeness(rule, msg, wanted = [...new Set(stems(msg))]) {
    const text = new Set(stems(rule.text)), ask = new Set(stems(rule.ask));
    const share = (w, field) => 1 / Math.max(1, this.rules.filter((o) => stems(o[field]).includes(w)).length);
    const found = wanted.filter((w) => text.has(w) || ask.has(w)).length / wanted.length;
    let score = found * 3 + (told(rule, msg) ? 1.5 : 0);
    wanted.forEach((w) => { if (text.has(w)) score += share(w, "text"); if (ask.has(w)) score += share(w, "ask"); });
    return { score, found };
  }

  explain(unit, ctx) {
    const path = this.fileOf[unit];
    const info = this.units.find((u) => u.id === unit);
    const tools = { tools: [{ kind: "read", path }] };
    const fn = findFunction(ctx.files[path] || "", unit);
    if (!fn) return [`I can't find ${this.label(unit)} in ${quote(path)} any more.`, tools];
    if (/raise NotImplementedError/.test(fn.text)) {
      return [`${this.label(unit)} isn't written yet. It's the part that ${info.about}. The rules for it are in the README.`, tools];
    }
    if (this.edited(unit, ctx)) return this.outlineOf({ path, name: unit, fn }, ctx);
    const now = this.behaviour(unit);
    return [`${this.label(unit)} ${info.about}.${now.length ? ` Right now it ${list(now)}.` : ""}`, tools];
  }

  anyFunction(msg, ctx) {
    for (const [path, text] of Object.entries(ctx.files)) {
      if (!path.endsWith(".py")) continue;
      for (const item of outline(text)) {
        const short = item.name.split(".").pop();
        if (short.startsWith("__")) continue;
        if (new RegExp(`(^|[^\\w])${escapeRe(short)}\\b`).test(msg) && (!COMMON.has(short) || spansOf(msg).some((s) => s.includes(short)))) {
          const fn = item.kind === "def" ? findFunction(text, item.name) : null;
          if (fn) return { path, name: item.name, fn };
        }
      }
    }
    return null;
  }

  outlineOf({ path, name, fn }) {
    const body = fn.text;
    const doc = (body.match(/"""([\s\S]*?)("""|$)/) || [])[1];
    const calls = [...new Set([...body.replace(/"""[\s\S]*?"""/g, "").matchAll(/([A-Za-z_][\w.]*)\s*\(/g)].map((m) => m[1]))]
      .filter((c) => !/^(def|if|while|for|return|and|or|not|in|with|elif|print|super|assert|lambda)$/.test(c) && c !== name.split(".").pop()).slice(0, 5);
    const raises = [...new Set([...body.matchAll(/raise (\w+)/g)].map((m) => m[1]))];
    const bits = [];
    if (doc) bits.push(doc.trim().split("\n")[0].replace(/\.$/, "") + ".");
    if (calls.length) bits.push(`It calls ${list(calls.map(quote))}.`);
    if (raises.length) bits.push(`It can raise ${list(raises.map(quote))}.`);
    const lines = body.split("\n");
    const shown = lines.slice(0, 24).map((l) => l.slice(fn.indent)).join("\n") + (lines.length > 24 ? "\n..." : "");
    return [`${quote(name)} is in ${quote(path)}, line ${fn.def + 1}. ${bits.join(" ")}\n\n\`\`\`python\n${shown}\n\`\`\``,
      { tools: [{ kind: "read", path }] }];
  }

  /* The README passage that shares the most uncommon words with a question. */
  search(msg, least) {
    if (!this.passages) {
      const file = this.project.files.find((f) => f.path === "README.md");
      let heading = "";
      this.passages = [];
      let fenced = false;
      for (const chunk of (file ? file.text : "").split("\n").reduce((acc, line) => {
        if (/^```/.test(line)) { fenced = !fenced; return acc; }
        if (fenced) return acc;
        if (/^#/.test(line)) acc.push(line);
        else if (/^\s*([-*]|\d+\.)\s|^\|/.test(line) || !acc.length || /^#/.test(acc[acc.length - 1]) || acc[acc.length - 1] === "") acc.push(line);
        else if (line.trim()) acc[acc.length - 1] += " " + line.trim();
        else acc.push("");
        return acc;
      }, [])) {
        if (/^#/.test(chunk)) heading = chunk.replace(/^#+\s*/, "");
        else if (chunk.trim() && !/^\|[\s|:-]+\|$/.test(chunk)) {
          this.passages.push({ heading, text: chunk.trim().replace(/^([-*]|\d+\.)\s+/, ""), stems: new Set(stems(chunk)) });
        }
      }
      this.weight = {};
      for (const p of this.passages) p.stems.forEach((s) => { this.weight[s] = (this.weight[s] || 0) + 1; });
    }
    const wanted = new Set(stems(msg));
    let best = null, top = 0;
    for (const p of this.passages) {
      let score = 0;
      wanted.forEach((s) => { if (p.stems.has(s)) score += Math.log(1 + this.passages.length / this.weight[s]); });
      score /= 1 + p.stems.size / 60;
      if (score > top) { top = score; best = p; }
    }
    return top >= least ? best : null;
  }

  cite(passage) {
    const text = passage.text.startsWith("|") ? passage.text.replace(/^\||\|$/g, "").split("|").map((c) => c.trim()).filter(Boolean).join(": ") : passage.text;
    return [`The README says, under *${passage.heading}*:\n\n> ${text}`, { tools: [{ kind: "read", path: "README.md" }] }];
  }

  /* -------------------------------------------------------- literal edits */
  literal(msg, core, units, say, ctx) {
    const editable = (path) => ctx.editable.includes(path);
    const files = ctx.files;
    const done = (path, text, summary) => say("literal", "On it.", {
      tools: [{ kind: "read", path }, { kind: "edit", path }],
      edit: { files: { [path]: text } }, done: `Done: ${summary} Click Run to check it.`,
    });
    const locked = (path) => say("chat", `${quote(path)} is locked, so I can't change it.`);
    const named = Object.keys(files).find((p) => msg.includes(p) || msg.includes(p.split("/").pop()));

    // A pasted function replaces the one with the same name.
    const fence = msg.match(/```(?:python|py)?\n([\s\S]*?)```/);
    if (fence) {
      const code = fence[1].replace(/\s+$/, "");
      const def = code.match(/^\s*(?:@.*\n\s*)*(?:async )?def (\w+)/m);
      if (def) {
        const unit = units.find((u) => u.split(".").pop() === def[1]);
        for (const path of unit ? [this.fileOf[unit]] : ctx.editable.filter((p) => p.endsWith(".py"))) {
          const fn = findFunction(files[path] || "", unit || def[1]);
          if (!fn) continue;
          const pad = code.match(/^\s*/)[0].length;
          const body = code.split("\n").map((l) => (l.trim() ? " ".repeat(fn.indent) + l.slice(Math.min(pad, l.search(/\S/))) : "")).join("\n");
          const src = files[path].split("\n");
          src.splice(fn.start, fn.end - fn.start, ...body.split("\n"));
          return done(path, src.join("\n"), `${quote(def[1])} is now the version you gave me.`);
        }
      }
    }

    const at = msg.match(/\bline (\d+)\b/i);
    const spans = spansOf(msg);
    const path = named && editable(named) ? named : units.length ? this.fileOf[units[0]] : ctx.openFile;

    if (at && !/`[^`]+`.*\b(to|with|by|into)\b.*`[^`]+`/i.test(msg)) {
      if (named && !editable(named)) return locked(named);
      if (!path || !editable(path)) return path ? locked(path) : null;
      const src = files[path].split("\n");
      const n = +at[1];
      if (n < 1 || n > src.length) return say("chat", `${quote(path)} has ${src.length} lines.`);
      const pad = src[n - 1].match(/^\s*/)[0];
      if (/^(delete|remove|drop)\b/i.test(core)) {
        const gone = src.splice(n - 1, 1)[0].trim();
        return done(path, src.join("\n"), `removed line ${n} (${quote(gone || "blank")}) from ${quote(path)}.`);
      }
      const code = spans[0] || (msg.match(/\b(?:to|with|say|read)\b[:\s]+(.+)$/i) || [])[1];
      if (code && /\b(after|below|under)\b/i.test(core)) {
        src.splice(n, 0, pad + code.trim());
        return done(path, src.join("\n"), `added ${quote(code.trim())} after line ${n} of ${quote(path)}.`);
      }
      if (code && /\b(before|above)\b/i.test(core)) {
        src.splice(n - 1, 0, pad + code.trim());
        return done(path, src.join("\n"), `added ${quote(code.trim())} before line ${n} of ${quote(path)}.`);
      }
      if (code && /^(change|replace|set|make|update|edit|turn)\b/i.test(core)) {
        src[n - 1] = pad + code.trim();
        return done(path, src.join("\n"), `line ${n} of ${quote(path)} is now ${quote(code.trim())}.`);
      }
    }

    const imported = core.match(/^(?:(?:add|include|insert|put) +(?:the |an? )?(?:line |statement )?)?`?((?:from [\w.]+ )?import [\w.]+(?: as \w+)?(?:, ?[\w.]+(?: as \w+)?)*)`?(?:\s+(?:at|to|in|into)\b.*)?[.!]?$/i)
      || core.match(/^(?:(?:add|include|insert|put) +(?:the |an? )?)?import (?:for |of )?`?([\w.]+)`?(?:\s+(?:at|to|in|into)\b.*)?[.!]?$/i);
    // "The import stops" is no order to import a module called `stops`.
    const module = imported && imported[1].replace(/^(from|import)\s+/i, "").match(/^\w+/)[0];
    if (imported && path && editable(path) && (spans.length || MODULES.has(module) || files[`${module}.py`])) {
      const statement = /import/.test(imported[1]) ? imported[1].trim() : `import ${imported[1]}`;
      const text = addImport(files[path], statement);
      return text ? done(path, text, `added ${quote(statement)} to ${quote(path)}.`) : say("done", `${quote(path)} already has ${quote(statement)}.`);
    }

    const codey = "(`[^`]+`|\"[^\"]+\"|'[^']+'|[<>=!+\\-*/%]{1,3}|\\d[\\d._]*|\\w+(?:_\\w+|\\.\\w+|\\(\\))+)";
    const strip = (s) => s.replace(/^[`"']|[`"']$/g, "");
    let m, a, b;
    if ((m = core.match(new RegExp(`^rename\\s+${codey.replace("|\\w+(?:", "|\\w+(?:")}\\s+(?:to|as|into)\\s+(\`?)(\\w+)`, "i"))) || (m = core.match(/^rename\s+(\w+)\s+(?:to|as|into)\s+(`?)(\w+)/i))) {
      a = strip(m[1]); b = m[3];
      const targets = ctx.editable.filter((p) => p.endsWith(".py") && new RegExp(`\\b${escapeRe(a)}\\b`).test(files[p]));
      if (!targets.length) return say("chat", `I can't find ${quote(a)} in a file I may edit.`);
      const changed = Object.fromEntries(targets.map((p) => [p, files[p].replace(new RegExp(`\\b${escapeRe(a)}\\b`, "g"), b)]));
      return say("literal", "On it.", {
        tools: targets.flatMap((p) => [{ kind: "read", path: p }, { kind: "edit", path: p }]), edit: { files: changed },
        done: `Done: renamed ${quote(a)} to ${quote(b)} in ${list(targets.map(quote))}. Locked files still use the old name. Click Run to check it.`,
      });
    }
    if ((m = core.match(new RegExp(`\\b(?:replace|change|swap|switch|turn|convert|update)\\b[^\`"'<>=]{0,24}?${codey}[^\`"']{0,24}?\\b(?:with|to|by|for|into)\\b[^\`"'<>=]{0,12}?${codey}`, "i")))) {
      a = strip(m[1]); b = strip(m[2]);
    } else if ((m = core.match(new RegExp(`\\b(?:use|should be|must be|needs? to be)\\b\\s+${codey}\\s*,?\\s*(?:instead of|rather than|not)\\s+${codey}`, "i")))) {
      a = strip(m[2]); b = strip(m[1]);
    }
    if (a !== undefined) return this.swap(a, b, { named, units, core, msg, at }, say, ctx, done, locked);

    if (/^(delete|remove|drop)\b/i.test(core) && spans.length && !this.read(msg).rules.length) {
      const target = ctx.editable.find((p) => files[p].includes(spans[0]));
      if (target) {
        const src = files[target].split("\n");
        const hits = src.map((l, i) => (l.includes(spans[0]) ? i : -1)).filter((i) => i >= 0);
        if (hits.length === 1) {
          const whole = src[hits[0]].trim() === spans[0].trim();
          if (whole) src.splice(hits[0], 1); else src[hits[0]] = src[hits[0]].replace(spans[0], "");
          return done(target, src.join("\n"), `removed ${quote(spans[0])} from line ${hits[0] + 1} of ${quote(target)}.`);
        }
      }
    }
    return null;
  }

  swap(a, b, { named, units, core, msg, at }, say, ctx, done, locked) {
    if (named && !ctx.editable.includes(named)) return locked(named);
    const files = ctx.files;
    const isWord = /^\w+$/.test(a);
    const op = /^[<>=!]{1,2}$/.test(a);
    const re = new RegExp(op ? `(?<![<>=!])${escapeRe(a)}(?![<>=])` : isWord ? `\\b${escapeRe(a)}\\b` : escapeRe(a), "g");
    const pool = named ? [named] : units.length ? [this.fileOf[units[0]]]
      : [ctx.openFile, ...ctx.editable].filter((p, i, all) => p && ctx.editable.includes(p) && all.indexOf(p) === i);
    for (const path of pool) {
      const text = files[path];
      let from = 0, to = text.length, where = quote(path);
      if (units.length) {
        const fn = findFunction(text, units[0]);
        if (fn) {
          const src = text.split("\n");
          from = src.slice(0, fn.def).join("\n").length;
          to = src.slice(0, fn.end).join("\n").length;
          where = this.label(units[0]);
        }
      } else if (at) {
        const src = text.split("\n");
        from = src.slice(0, +at[1] - 1).join("\n").length;
        to = src.slice(0, +at[1]).join("\n").length;
        where = `line ${at[1]} of ${quote(path)}`;
      }
      const part = text.slice(from, to);
      const hits = [...part.matchAll(re)];
      if (!hits.length) continue;
      if (hits.length > 1 && !/\b(all|every|each|everywhere|both)\b/i.test(core)) {
        const lines = [...new Set(hits.map((h) => lineOf(text, from + h.index)))];
        if (lines.length > 1) return say("chat", `${quote(a)} appears ${hits.length} times in ${where} (lines ${list(lines.slice(0, 6).map(String))}). Give me the line, or say “all of them”.`);
      }
      const line = lineOf(text, from + hits[0].index);
      return done(path, text.slice(0, from) + part.replace(re, () => b) + text.slice(to),
        `${quote(a)} is now ${quote(b)} ${hits.length > 1 ? `in ${plural(hits.length, "place")}` : `on line ${line}`} of ${quote(path)}.`);
    }
    // Words such as "change the limit to 5" may be about a rule instead.
    if (this.read(msg).rules.length) return null;
    return say("chat", `I can't find ${quote(a)} ${units.length ? `in ${this.label(units[0])}` : "in the files I may edit"}.`);
  }

  /* --------------------------------------------------------------- tests */
  writeTest(msg, core, rules, say, ctx) {
    if (!/^(write|add|create|make|generate|cover)\b.{0,40}\b(tests?|test case|regression)\b/i.test(core)) return null;
    const path = this.kind.extra, pytest = this.kind.style === "pytest";
    const equal = (a, b) => (pytest ? `assert ${a} == ${b}` : `self.assertEqual(${a}, ${b})`);
    const spans = spansOf(msg);
    let body = null, name = null;
    const raises = msg.match(/\brais\w+\s+`?(\w*(?:Error|Exception|\b[A-Z]\w+))`?/);
    // Only a call of the project's own code can be tested, not one of `int(...)` that explains a rule.
    const code = Object.values(ctx.files).join("\n");
    const call = spans.find((s) => /\w\(.*\)/.test(s) && [...s.matchAll(/(\w+)\(/g)].some((m) => new RegExp(`^ *(def|class) ${m[1]}\\b`, "m").test(code)));
    if (call && raises) {
      body = `with ${pytest ? "pytest.raises" : "self.assertRaises"}(${raises[1]}):\n    ${call}`;
    } else if (call && /==/.test(call)) {
      const [left, right] = call.split(/\s*==\s*/);
      body = equal(left, right);
    } else if (call) {
      const value = spans.find((s) => s !== call) || (msg.match(/\b(?:returns?|equals?|is|gives?|be|==)\s+(-?[\d.]+|True|False|None|\[[^\]]*\]|\{[^}]*\}|"[^"]*"|'[^']*')/) || [])[1];
      if (value) body = equal(call, value);
    }
    if (!body) {
      const [rule] = this.rules.filter((r) => r.test && (rules.includes(r) || this.given(msg).includes(r))).map((r) => [this.closeness(r, msg).score, r])
        .sort((a, b) => b[0] - a[0]).map((pair) => pair[1]);
      if (rule) { body = rule.test; name = rule.id; }
    }
    if (!body) {
      return say("vague", `Give me the exact call and what it should return, for example: add a test that \`f(2)\` returns \`4\`. I'll put it in ${quote(path)}.`, { vague: true });
    }
    const setup = this.fixture.setup.replace(/^\n+|\n+$/g, "");
    const used = new Set([...`${setup}\n${body}`.matchAll(/[A-Za-z_]\w*/g)].map((m) => m[0]));
    const std = this.fixture.imports.filter((line) => used.has(line.match(/\w+$/)[0]));
    const imports = [];
    for (const [file, text] of Object.entries(ctx.files)) {
      if (!file.endsWith(".py") || /(^|\/)(test_\w+|server|main|conftest)\.py$/.test(file)) continue;
      const names = [...text.matchAll(/^(?:class|def) (\w+)|^([A-Z][A-Z_]+|\w+) = /gm)].map((m) => m[1] || m[2]).filter((n) => used.has(n));
      if (names.length) imports.push(`from ${file.slice(0, -3).replace(/\//g, ".")} import ${[...new Set(names)].sort().join(", ")}`);
    }
    const old = ctx.files[path];
    const count = old ? (old.match(/def test_/g) || []).length + 1 : 1;
    const indent = (code) => code.split("\n").map((l) => (l ? "    " + l : "")).join("\n");
    const title = `test_${name || (call ? call.match(/(\w+)\(/)[1].toLowerCase() : "extra")}_${count}`;
    const test = `def ${title}(${pytest ? "" : "self"}):\n${indent(body)}`;
    const method = `${pytest ? test : indent(test)}\n`;
    let text = old;
    if (!text) {
      const head = [(pytest ? std : [...std, "import unittest"]).sort(), imports].filter((lines) => lines.length).map((lines) => lines.join("\n")).join("\n\n");
      text = `${head}\n\n\n${pytest ? "" : `class ExtraTests(unittest.TestCase):\n${setup ? `${indent(setup)}\n\n` : ""}`}${method}`;
    } else {
      for (const line of [...std, ...imports]) text = addImport(text, line) || text;
      text = `${text.trimEnd()}${pytest ? "\n\n\n" : "\n\n"}${method}`;
    }
    return say("test", "I'll add that test.", {
      tools: [{ kind: old ? "edit" : "create", path }], edit: { files: { [path]: text } }, wroteTest: true,
      done: `Done: added a test to ${quote(path)}:\n\n\`\`\`python\n${body}\n\`\`\`\n\nClick Run to check it.`,
    });
  }

  /* A file that is back to the way it came: forget what was done to it. */
  sync(files, starter) {
    for (const path of Object.keys(this.templates)) {
      if (files[path] !== starter[path]) continue;
      const mine = this.units.map((u) => u.id).filter((u) => this.fileOf[u] === path);
      if (this.project.kind === "build") this.memory.units = this.memory.units.filter((u) => !mine.includes(u));
      for (const r of this.rules) if (mine.includes(r.unit)) delete this.memory.flags[r.id];
    }
  }

  /* A new conversation: what was said is gone, what was built stays. */
  forget() {
    this.memory.told = [];
    this.memory.pending = null;
    this.memory.vague = 0;
  }

  /* An accepted edit becomes what the agent remembers about the code. */
  accept(edit) {
    if (edit.memory) { this.memory.units = edit.memory.units; this.memory.flags = edit.memory.flags; }
    this.memory.vague = 0;
  }
}

const STOP = new Set(("a an and are as at be been by can do does for from has have how i if in into is it its may me more my no not of on or " +
  "our own say says so such than that the their them then there these they this to up use was what when where which who why will with " +
  "would you your readme spec rule rules should must supposed tell explain happen happens function method code").split(" "));

export function stems(text) {
  return (text.toLowerCase().match(/[a-z_][a-z0-9_]+|\d+/g) || [])
    .filter((w) => !STOP.has(w))
    .map((w) => (w.length > 4 ? w.replace(/(ations?|ings?|ies|ed|es|ly|s)$/, "") : w.replace(/s$/, "")));
}
