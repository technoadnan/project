/* Recognises a rule that is stated in other words.
 *
 * Every rule comes with some sentences in which people state it (README text,
 * wordings.json). A sentence of the learner is compared with them: shared words
 * count, and so do pairs of neighbours; the fewer rules use a word, the more.
 * "Make it work" has nothing in common with any of them, and that is the point:
 * Rookie wants to be told what to do. */

const list = (text) => text.trim().split(/\s+/);

const STOP = new Set(list(`a an and are as at be been by can could do does for from had has have he her him his how i if in into is it its just
  may me might more my of on or our own say says she should so such than that the their them then there these they this to too up use us very was
  we were what when where which who why will with would you your also got get gets really must rule rules function method code don s t it's`));

// Words that come up in any request. A likeness needs two others.
const GENERIC = `fix bug bugs test tests error errors work works wrong right everything all make handle proper properly follow finish rest part
  parts case cases edge output input file project implement write done thing something anything nothing other another next new way name names used
  using read look see find need needs want one two second pass fail fails sure careful detail details best correct mistake problem issue run call
  return returned returns raise check add put set only still already again here like good better well now not no public whole complete change keep
  value values type types hint hints`;

// Words that mean the same in these projects.
const SAME = {};
for (const line of ["reject refuse deny decline disallow forbid", "raise throw", "trim strip", "remove delete drop erase", "keep kept stay remain preserve",
  "change modify alter mutate", "store save persist", "start begin beginning", "whole entire complete full", "integer int", "string str",
  "blank empty whitespace", "missing absent lacking", "earlier previous old older", "large big bigger larger huge greater high higher",
  "small smaller low lower less fewer", "same equal identical", "twice duplicate double", "exact precise", "order sort sequence",
  "invalid wrong bad broken incorrect", "fail crash", "somebody someone person people", "parallel concurrent simultaneous", "result answer response",
  "first earliest oldest", "copy clone"]) {
  const [one, ...others] = list(line).map(stem);
  others.forEach((o) => { SAME[o] = one; });
}

function stem(word) {
  const w = word.length > 4 ? word.replace(/(ations?|ings?|ies|ied|ed|es|ly|s)$/, "") : word.replace(/s$/, "");
  return w.length > 3 ? w.replace(/[ey]$/, "").replace(/([bdfgklmnprt])\1$/, "$1") : w;
}

function words(text) {
  const plain = text.toLowerCase().replace(/[‘’]/g, "'").replace(/n't\b/g, " not").replace(/deep_?cop/g, "deep cop");
  return (plain.match(/[a-z_][a-z0-9_]*|\d+/g) || []).filter((w) => !STOP.has(w)).map((w) => SAME[stem(w)] || stem(w));
}

const normal = (text) => list(text).map((w) => SAME[stem(w)] || stem(w));
const generic = new Set(normal(GENERIC));
// One project is about issues and projects.
const empty = new Set([...[...generic].filter((w) => !["issu", "project"].includes(w)), ...normal("try again same before missing unused please api readme overview break breaks meant everywhere somewhere")]);

/* Does a text say anything in particular? "Handle errors properly" doesn't. */
export const specific = (text) => /[\d`<>=]/.test(text) || words(text).some((w) => !empty.has(w));

/* Words, and pairs of neighbours as "one two". */
function features(text) {
  const w = words(text);
  return [...new Set([...w, ...w.slice(1).map((x, i) => `${w[i]} ${x}`)])];
}

export class Likeness {
  constructor(rules) {
    this.entries = rules.map((rule) => {
      const examples = [rule.text, rule.say, rule.ask, ...(rule.like || [])].map(features);
      return { rule, examples: examples.map((e) => new Set(e)), all: new Set(examples.flat()) };
    });
    this.uses = {};
    for (const { all } of this.entries) all.forEach((f) => { this.uses[f] = (this.uses[f] || 0) + 1; });
    for (const e of this.entries) e.sizes = e.examples.map((x) => Math.sqrt(this.weigh([...x])) || 1);
  }

  /* Rare features weigh more. One that no rule uses counts against a likeness. */
  weigh(found) {
    const n = this.entries.length;
    return found.reduce((sum, f) => sum + (this.uses[f] ? Math.log(1 + n / this.uses[f]) : 0.7 * Math.log(1 + n)) ** 2, 0);
  }

  /* Every rule with its likeness to a text from 0 to 1, the closest first. */
  rank(text) {
    const asked = features(text), size = Math.sqrt(this.weigh(asked)) || 1, long = asked.filter((f) => !f.includes(" ")).length >= 4;
    return this.entries.map(({ rule, examples, all, sizes }) => {
      const shared = asked.filter((f) => all.has(f));
      const closest = Math.max(...examples.map((e, i) => this.weigh(asked.filter((f) => e.has(f))) / (size * sizes[i])));
      return { rule, score: 0.6 * Math.sqrt(this.weigh(shared)) / size + 0.4 * closest, long, hits: shared.filter((f) => !f.includes(" ") && !generic.has(f)).length };
    }).sort((a, b) => b.score - a.score);
  }

  /* The rule out of `among` that is clearly meant, given a ranking: it has
   * words in common that say something, stands out from the others, and no rule
   * that isn't asked for is much closer. */
  clear(ranked, among, least = 0.33) {
    const [first, second] = ranked.filter(({ rule }) => among.includes(rule));
    if (!first || first.score < least || first.hits < (first.long && first.score >= 0.7 ? 1 : 2)) return null;
    return (!second || first.score - second.score >= 0.04) && first.score * 1.3 >= ranked[0].score ? first.rule : null;
  }
}
