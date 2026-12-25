/* Undo and redo for every file. The browser's own undo forgets a file as soon
 * as another one is shown, and it knows nothing about the agent's edits. */
const PAUSE = 900;    // letters typed without a longer break belong together
const KEEP = 500;

/* The one place where two texts differ. What comes after the caret is the same
 * in both, which tells "aa" typed before an "a" from "aa" typed after it. */
export function difference(before, after, caret) {
  const most = Math.min(before.length, after.length);
  const same = (n, limit) => {
    let i = 0;
    while (i < limit && before[n(i, before)] === after[n(i, after)]) i++;
    return i;
  };
  const fromEnd = (i, text) => text.length - 1 - i;
  const tail = caret === undefined ? 0 : same(fromEnd, Math.min(most, after.length - caret));
  const at = same((i) => i, most - tail);
  const end = caret === undefined ? same(fromEnd, most - at) : tail;
  return { at, out: before.slice(at, before.length - end), put: after.slice(at, after.length - end) };
}

export class History {
  constructor() { this.files = new Map(); }

  of(path) {
    if (!this.files.has(path)) this.files.set(path, { past: [], future: [] });
    return this.files.get(path);
  }

  forget(path) { this.files.delete(path); }

  /* One change. Without a caret it comes from elsewhere, and is a step of its own. */
  record(path, before, after, caret) {
    if (before === after) return;
    const file = this.of(path), last = file.past[file.past.length - 1];
    const step = { ...difference(before, after, caret), time: Date.now(), whole: caret === undefined };
    file.future = [];
    if (last && !last.whole && !step.whole && step.time - last.time < PAUSE && join(last, step)) { last.time = step.time; return; }
    file.past.push(step);
    if (file.past.length > KEEP) file.past.shift();
  }

  undo(path, text) { return this.go(path, text, "past", "future"); }
  redo(path, text) { return this.go(path, text, "future", "past"); }

  go(path, text, from, to) {
    const file = this.of(path), step = file[from].pop();
    if (!step) return null;
    const [gone, back] = from === "past" ? [step.put, step.out] : [step.out, step.put];
    if (!text.startsWith(gone, step.at)) { this.forget(path); return null; }
    step.whole = true;
    file[to].push(step);
    return { text: text.slice(0, step.at) + back + text.slice(step.at + gone.length), caret: step.at + back.length };
  }
}

/* Adds a change to the one before it, if they're one word or one row of
 * deleted letters. */
function join(last, step) {
  if (!step.out && last.put && step.at === last.at + last.put.length && !step.put.includes("\n") && !(/\s$/.test(last.put) && /\S/.test(step.put))) {
    last.put += step.put;
  } else if (!step.put && !last.put && step.at + step.out.length === last.at) {
    last.at = step.at;
    last.out = step.out + last.out;
  } else if (!step.put && !last.put && step.at === last.at) {
    last.out += step.out;
  } else return false;
  return true;
}
