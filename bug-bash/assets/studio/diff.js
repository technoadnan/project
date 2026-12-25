/* Line diffs, unified hunks and a three-way merge. */

/* Matching line pairs [[i, j], ...] of a longest common subsequence. */
function matches(a, b) {
  let start = 0, endA = a.length, endB = b.length;
  const head = [], tail = [];
  while (start < endA && start < endB && a[start] === b[start]) { head.push([start, start]); start++; }
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA--; endB--; tail.unshift([endA, endB]); }
  const n = endA - start, m = endB - start;
  const middle = [];
  if (n && m) {
    const width = m + 1;
    const table = new Uint32Array((n + 1) * width);
    for (let i = n - 1; i >= 0; i--)
      for (let j = m - 1; j >= 0; j--)
        table[i * width + j] = a[start + i] === b[start + j]
          ? table[(i + 1) * width + j + 1] + 1
          : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
    for (let i = 0, j = 0; i < n && j < m;) {
      if (a[start + i] === b[start + j]) { middle.push([start + i, start + j]); i++; j++; }
      else if (table[(i + 1) * width + j] >= table[i * width + j + 1]) i++;
      else j++;
    }
  }
  return head.concat(middle, tail);
}

const lines = (text) => {
  const out = text.split("\n");
  if (out[out.length - 1] === "") out.pop();
  return out;
};

/* [{t: " " | "-" | "+", text, a, b}] with 1-based line numbers. */
export function diffLines(before, after) {
  const a = lines(before), b = lines(after), out = [];
  let i = 0, j = 0;
  for (const [mi, mj] of [...matches(a, b), [a.length, b.length]]) {
    while (i < mi) out.push({ t: "-", text: a[i], a: ++i });
    while (j < mj) out.push({ t: "+", text: b[j], b: ++j });
    if (i < a.length && j < b.length) out.push({ t: " ", text: a[i], a: ++i, b: ++j });
  }
  return out;
}

export function counts(before, after) {
  let add = 0, del = 0;
  for (const l of diffLines(before, after)) { if (l.t === "+") add++; else if (l.t === "-") del++; }
  return { add, del };
}

/* Hunks with `context` unchanged lines around each change. */
export function hunks(before, after, context = 3) {
  const all = diffLines(before, after), out = [];
  let hunk = null, quiet = 0;
  all.forEach((line, i) => {
    if (line.t !== " ") {
      if (!hunk) {
        hunk = { lines: all.slice(Math.max(0, i - context), i) };
        out.push(hunk);
      }
      hunk.lines.push(line);
      quiet = 0;
    } else if (hunk) {
      hunk.lines.push(line);
      if (++quiet > context * 2) {
        hunk.lines.length -= quiet - context;
        hunk = null;
      }
    }
  });
  if (hunk && quiet > context) hunk.lines.length -= quiet - context;
  for (const h of out) {
    const olds = h.lines.filter((l) => l.a), news = h.lines.filter((l) => l.b);
    h.head = `@@ -${olds.length ? olds[0].a : 0},${olds.length} +${news.length ? news[0].b : 0},${news.length} @@`;
  }
  return out;
}

export function unified(path, before, after) {
  const body = hunks(before, after).map((h) => [h.head, ...h.lines.map((l) => l.t + l.text)].join("\n"));
  return body.length ? [`--- a/${path}`, `+++ b/${path}`, ...body].join("\n") + "\n" : "";
}

/* Applies the change base -> theirs on top of `mine`. Where both changed the
 * same lines, theirs wins and the clash is counted. */
export function merge3(base, mine, theirs) {
  const o = lines(base), a = lines(mine), b = lines(theirs);
  const inA = new Map(matches(o, a)), inB = new Map(matches(o, b));
  const out = [];
  let i = 0, ai = 0, bi = 0, clashes = 0;
  const same = (x, y) => x.length === y.length && x.every((l, k) => l === y[k]);
  while (i <= o.length) {
    // Next base line that both sides kept.
    let k = i;
    while (k < o.length && !(inA.has(k) && inB.has(k))) k++;
    const aEnd = k < o.length ? inA.get(k) : a.length;
    const bEnd = k < o.length ? inB.get(k) : b.length;
    const chunkO = o.slice(i, k), chunkA = a.slice(ai, aEnd), chunkB = b.slice(bi, bEnd);
    if (same(chunkB, chunkO)) out.push(...chunkA);
    else {
      if (!same(chunkA, chunkO) && !same(chunkA, chunkB)) clashes++;
      out.push(...chunkB);
    }
    if (k < o.length) out.push(o[k]);
    i = k + 1; ai = aEnd + 1; bi = bEnd + 1;
  }
  return { text: out.join("\n") + "\n", clashes };
}
