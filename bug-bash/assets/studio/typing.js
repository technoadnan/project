/* What an editor adds while you type: closing brackets and quotes, and the
 * right indent on a new line. Works on plain text, so it can be tested alone. */
const CLOSES = { "(": ")", "[": "]", "{": "}" };
const OPENS = { ")": "(", "]": "[", "}": "{" };
const QUOTES = ["\"", "'"];
const free = (next) => !next || /[\s;:.,=}\])>]/.test(next);
const count = (text, char) => text.split(char).length - 1;

export const lineStart = (text, at) => text.lastIndexOf("\n", at - 1) + 1;
export const lineEnd = (text, at) => { const end = text.indexOf("\n", at); return end < 0 ? text.length : end; };

/* What a place in Python code belongs to: a string (its quotes), a comment
 * ("#") or neither (""). */
export function inside(text, at) {
  let open = "", i = 0;
  while (i < at) {
    const c = text[i];
    if (open) {
      if (c === "\\") i += 2;
      else if (text.startsWith(open, i) && i + open.length <= at) { i += open.length; open = ""; }
      else { if (c === "\n" && open.length === 1) open = ""; i++; }
    } else if (c === "#") {
      const end = lineEnd(text, i);
      if (end >= at) return "#";
      i = end;
    } else if (QUOTES.includes(c)) {
      const long = c.repeat(3);
      open = text.startsWith(long, i) && i + 3 <= at ? long : c;
      i += open.length;
    } else i++;
  }
  return open;
}

/* What typing a bracket or a quote does: {put, from, to} to insert a text and
 * select a part of it, {over: true} to step over the character that is already
 * there, or null for nothing special. */
export function typed(text, from, to, char) {
  const quote = QUOTES.includes(char), next = text[to] || "", before = text[from - 1] || "";
  if (from !== to) {
    if (!quote && !CLOSES[char]) return null;
    const chosen = text.slice(from, to);
    if (quote && QUOTES.includes(chosen)) return null;
    return { put: char + chosen + (CLOSES[char] || char), from: 1, to: 1 + chosen.length };
  }
  const line = text.slice(lineStart(text, from), lineEnd(text, from));
  if (OPENS[char]) return next === char && count(line, char) >= count(line, OPENS[char]) ? { over: true } : null;
  if (CLOSES[char]) {
    const missing = next === CLOSES[char] && count(line, next) > count(line, char);
    return free(next) && !missing ? { put: char + CLOSES[char], from: 1, to: 1 } : null;
  }
  if (!quote) return null;
  const string = inside(text, from);
  if (string === "#") return null;
  if (string) {
    if (string[0] !== char || next !== char) return null;
    let done = 0;
    while (done < string.length - 1 && text[from - 1 - done] === char) done++;
    return string.length === 1 || text.startsWith(string, from - done) ? { over: true } : null;
  }
  if (before === char) {
    // The third quote in a row starts a long string.
    return text[from - 2] === char && text[from - 3] !== char && free(next) ? { put: char.repeat(4), from: 1, to: 1 } : null;
  }
  const word = /\w*$/.exec(text.slice(Math.max(0, from - 40), from))[0];
  if (word && !/^([rbuf]|[bf]r|r[bf])$/i.test(word)) return null;
  return free(next) ? { put: char + char, from: 1, to: 1 } : null;
}

/* Is the place between two brackets or quotes with nothing in them? */
export function emptyPair(text, at) {
  const open = text[at - 1], next = text[at];
  if (!open || !next) return false;
  return CLOSES[open] === next || (open === next && QUOTES.includes(open) && inside(text, at) === open);
}

/* What Enter inserts at a place, and where the caret goes in it. */
export function newLine(text, at) {
  const line = text.slice(lineStart(text, at), at), indent = /^ */.exec(line)[0];
  if (CLOSES[text[at - 1]] && CLOSES[text[at - 1]] === text[at]) return { put: `\n${indent}    \n${indent}`, caret: indent.length + 5 };
  const deeper = /[:([{]\s*(#.*)?$/.test(line), leaves = /^\s*(return|raise|break|continue|pass)\b/.test(line);
  const put = "\n" + (deeper ? indent + "    " : leaves ? indent.slice(4) : indent);
  return { put, caret: put.length };
}
