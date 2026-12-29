/* Loads the notes and the recorded runs, and answers "which pattern fits these words?" */
export const items = [], by = new Map();
const runs = new Map();

export async function load() {
  (await (await fetch("data/index.json")).json()).forEach(i => { items.push(i); by.set(i.id, i); });
}
export async function runOf(item) {
  if (!runs.has(item.pat)) runs.set(item.pat, fetch(`data/${item.pat}.json`).then(r => { if (!r.ok) throw new Error("missing"); return r.json(); }).then(a => new Map(a.map(r => [r.id, r]))).catch(e => { runs.delete(item.pat); throw e; }));
  return (await runs.get(item.pat)).get(item.id);
}
export const patterns = () => items.filter(i => i.kind === "pattern");
export const of = (pat, kind) => items.filter(i => i.pat === pat && i.kind === kind);
export const href = i => "#" + { pattern: "p-", problem: "q-", drill: "d-" }[i.kind] + i.id;
export const ref = s => { const [id, why] = s.split("|").map(x => x.trim()); return { item: by.get(id), why }; };
export const url = i => (i.lc ? `https://leetcode.com/problems/${i.lc.split(" ")[1]}/` : i.link || "");
/** What a link is called: the site it leads to. */
export const site = u => (/leetcode\.com/.test(u) ? "LeetCode" : /geeksforgeeks\.org/.test(u) ? "GeeksforGeeks" : /codertrain/.test(u) ? "Codertrain" : "Problem page");

const STOP = new Set("a an the of to in on is it and or for with that this you your i how many what which can at most one two each every be as by from are was not no do does if my me s t all find return given".split(" "));
const stem = w => w.replace(/(ing|ed|es|s)$/, "");
const words = s => s.toLowerCase().split(/[^a-z0-9]+/).filter(w => w && !STOP.has(w)).map(stem);
let index = null;
export function match(q) {
  index ||= patterns().map(p => {
    const lines = [], add = (t, w) => lines.push({ text: t, w, set: new Set(words(t)) });
    p.when.forEach(t => add(t, 3)); add(p.name, 3); add(p.idea, 1.6);
    of(p.id, "drill").forEach(d => d.tell.forEach(t => { const [a, b] = t.split(" => "); lines.push({ text: b, said: a.replace(/"/g, ""), w: 2, set: new Set(words(t)) }); }));
    of(p.id, "problem").forEach(d => { add(d.ask, 1.2); add(d.name, 1.5); });
    return { p, lines };
  });
  const T = words(q); if (!T.length) return [];
  const hit = (set, w) => set.has(w) || (w.length > 3 && [...set].some(x => x.startsWith(w) || (x.length > 3 && w.startsWith(x))));
  const rare = T.map(w => Math.log(1 + 29 / (1 + index.filter(d => d.lines.some(l => hit(l.set, w))).length)));
  return index.map(({ p, lines }) => {
    let score = 0, best = null, top = 0;
    T.forEach((w, i) => { score += rare[i] * Math.max(0, ...lines.map(l => (hit(l.set, w) ? l.w : 0))); });
    lines.forEach(l => { const n = T.reduce((s, w, i) => s + (hit(l.set, w) ? rare[i] : 0), 0) * l.w; if (n > top) { top = n; best = l; } });
    const said = q.trim().toLowerCase(), exact = lines.find(l => l.w === 3 && l.text.toLowerCase().includes(`"${said}"`)) || lines.find(l => l.w === 3 && l.text.toLowerCase().includes(said));
    if (exact) { score += exact.text.toLowerCase().includes(`"${said}"`) ? 14 : 5; best = exact; }
    return { p, score: score + top, line: best };
  }).filter(r => r.score > 1).sort((a, b) => b.score - a.score).filter((r, _, a) => r.score > a[0].score * .35);
}
