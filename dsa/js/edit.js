/* The keyboard of the code editor: undo and redo, Tab, Enter, Backspace, comments.
   A text field forgets how to undo as soon as a script changes its text, and Enter and Tab here do that. So the steps are kept here. */
const PAUSE = 1200, MOST = 400;
const past = new Map();                                            // per problem: { L: [{ v, a, b, a0, b0 }], i, y }. Stays until the page is reloaded, also when you look at something else

/** Pasted code brings tabs, odd spaces and curly quotes. Python takes none of them. */
const clean = v => v.replace(/\r\n?/g, "\n").replace(/\t/g, "    ").replace(/[\u00a0\u2000-\u200a\u202f\u3000]/g, " ").replace(/[\u200b\u2060\ufeff]/g, "").replace(/[\u201c\u201d]/g, '"').replace(/[\u2018\u2019]/g, "'");
const indent = l => l.match(/^ */)[0].length;
/** A line without its texts and its comment, to see what it ends with. */
const bones = l => l.replace(/"(\\.|[^"\\])*"|'(\\.|[^'\\])*'/g, "0").replace(/#.*/, "").trimEnd();
const open = l => (l.match(/[([{]/g) || []).length - (l.match(/[)\]}]/g) || []).length;

/** `change(text)` hears every change. `mod(key)` gets the keys this file doesn't use, like Cmd + Enter; it returns true when it took one. */
export function editor(ta, id, { change, mod }) {
  let H = past.get(id), before = [0, 0], mine = false, kind = "", when = 0, esced = false; const ears = new Set();
  const n0 = ta.value.length, now0 = { v: ta.value, a: n0, b: n0, a0: 0, b0: 0 };
  if (!H) past.set(id, H = { L: [now0], i: 0, y: 0 }); else if (H.L[H.i].v !== ta.value) H.L.splice(++H.i, 1e9, now0);          // changed somewhere else meanwhile
  const at = () => [ta.selectionStart, ta.selectionEnd], tell = () => ears.forEach(f => f(H.i > 0, H.i < H.L.length - 1));
  /** Only the part that differs is typed in, so the browser's own Undo (menu, shaking a phone) stays alive and can be answered below. */
  const write = (v, a, b) => {
    const o = ta.value; let p = 0, s = 0; while (p < o.length && p < v.length && o[p] === v[p]) p++; while (s < o.length - p && s < v.length - p && o[o.length - 1 - s] === v[v.length - 1 - s]) s++;
    if (o !== v) {
      mine = true; if (document.activeElement !== ta) ta.focus({ preventScroll: true });
      ta.setSelectionRange(p, o.length - s); const t = v.slice(p, v.length - s);
      try { document.execCommand(t ? "insertText" : "delete", false, t); } catch { /* set it below */ }
      if (ta.value !== v) ta.value = v; mine = false;
    }
    ta.setSelectionRange(a, b);
  };
  const push = (v, [a0, b0], [a, b], k = "") => {
    const now = Date.now(), top = H.L[H.i];
    if (v === top.v) { top.a = a; top.b = b; return; }
    if (k && k === kind && now - when < PAUSE && H.i && a0 === b0 && a0 === top.a && top.a === top.b) Object.assign(top, { v, a, b });       // still the same word
    else { H.L.splice(H.i + 1, 1e9, { v, a, b, a0, b0 }); if (H.L.length > MOST) H.L.shift(); H.i = H.L.length - 1; }
    kind = k; when = now; change(v); tell();
  };
  /** One step of its own: the new text and where the caret stands then. */
  const put = (v, a, b = a) => { const was = at(); write(v, a, b); push(v, was, [a, b]); };
  const insert = t => { const [a, b] = at(), v = ta.value; put(v.slice(0, a) + t + v.slice(b), a + t.length); };
  const step = d => {
    const from = H.L[H.i], to = H.L[H.i + d]; if (!to) { if (ta.value !== from.v) write(from.v, from.a, from.b); return; }
    H.i += d; kind = ""; d < 0 ? write(to.v, from.a0, from.b0) : write(to.v, to.a, to.b); change(to.v); tell();
  };

  /** Changes every line the selection touches. `f` gives the new line; the selection stays on the same text. */
  const lines = f => {
    const [a, b] = at(), v = ta.value, from = v.lastIndexOf("\n", a - 1) + 1; let to = v.indexOf("\n", b > a && v[b - 1] === "\n" ? b - 1 : b); if (to < 0) to = v.length;
    const old = v.slice(from, to).split("\n"), neu = f(old); let p = from, da = 0, db = 0;
    old.forEach((l, k) => {                                                     // [where the lines differ, by how much]
      const n = neu[k], d = n.length - l.length; let c = 0; while (c < l.length && c < n.length && l[c] === n[c]) c++;
      const move = x => (x < p ? 0 : d < 0 ? -Math.min(-d, Math.max(0, x - p - c)) : x - p >= c && (x > p || a === b) ? d : 0); da += move(a); db += move(b); p += l.length + 1;
    });
    if (neu.join("\n") !== old.join("\n")) put(v.slice(0, from) + neu.join("\n") + v.slice(to), a + da, b + db);
  };
  const right = L => L.map(l => (l.trim() ? "    " + l : l)), left = L => L.map(l => l.slice(Math.min(4, indent(l))));
  const note = L => {
    const full = L.filter(l => l.trim()), off = full.length && full.every(l => /^ *#/.test(l)), n = Math.min(...full.map(indent));
    return off ? L.map(l => l.replace(/^( *)# ?/, "$1")) : L.map(l => (l.trim() ? l.slice(0, n) + "# " + l.slice(n) : l));
  };
  const enter = () => {
    const [a, b] = at(), v = ta.value, line = v.slice(v.lastIndexOf("\n", a - 1) + 1, a), rest = v.slice(b).split("\n")[0], l = bones(line), deep = open(l) > 0;
    const d = indent(line) + (deep || /:$/.test(l) ? 4 : !rest.trim() && /^ *(return|break|continue|pass|raise)\b/.test(l) ? -4 : 0);
    insert("\n" + " ".repeat(Math.max(0, d)));
  };

  ta.addEventListener("beforeinput", e => {
    if (mine || e.isComposing) return; before = at(); if (!e.cancelable) return;
    if (/^history/.test(e.inputType)) { e.preventDefault(); step(e.inputType === "historyUndo" ? -1 : 1); }
    else if (/^insert(LineBreak|Paragraph)$/.test(e.inputType)) { e.preventDefault(); enter(); }                // phone keyboards that don't say "Enter"
  });
  const typed = e => {
    if (mine) return; if (e.isComposing) return change(ta.value); if (/^history/.test(e.inputType || "")) return step(e.inputType === "historyUndo" ? -1 : 1);
    const raw = ta.value, [a, b] = at(), v = clean(raw), to = v === raw ? [a, b] : [clean(raw.slice(0, a)).length, clean(raw.slice(0, b)).length]; if (v !== raw) write(v, ...to);
    const t = e.data || "", word = e.inputType === "insertText" && t.length === 1, fresh = word && t !== " " && raw[a - 2] === " ";            // a step is a word
    if (fresh) kind = ""; push(v, before, to, word ? "type" : e.inputType === "deleteContentBackward" ? "back" : "");
  };
  ta.addEventListener("input", typed); ta.addEventListener("compositionstart", () => (before = at())); ta.addEventListener("compositionend", e => setTimeout(() => typed({ inputType: "", data: e.data })));
  ta.addEventListener("keydown", e => {
    if (e.isComposing || e.key === "Shift") return;
    const cmd = e.metaKey || e.ctrlKey, key = /^[ -~]$/.test(e.key) ? e.key.toLowerCase() : e.key.length > 1 ? e.key : e.code.replace("Key", "").toLowerCase(), [a, b] = at(), v = ta.value, line = v.slice(v.lastIndexOf("\n", a - 1) + 1, a), take = f => { e.preventDefault(); f(); }, was = esced; esced = false;
    if (e.key === "Escape") esced = true;                                                                     // Esc, then Tab leaves the editor
    else if (e.altKey) return;                                                                                // Option and AltGr type characters
    else if (cmd && key === "z") take(() => step(e.shiftKey ? 1 : -1));
    else if (e.ctrlKey && key === "y") take(() => step(1));
    else if (cmd && key === "/") take(() => lines(note));
    else if (cmd && key === "s") take(() => {});                                                              // it is saved while you type
    else if (cmd) { if (mod(e.key)) e.preventDefault(); }
    else if (e.key === "Tab" && !was) take(() => (e.shiftKey ? lines(left) : a !== b ? lines(right) : insert(" ".repeat(4 - line.length % 4))));
    else if (e.key === "Enter") take(enter);
    else if (e.key === "Backspace" && !e.shiftKey && a === b && /^ +$/.test(line)) take(() => { const n = line.length % 4 || 4; put(v.slice(0, a - n) + v.slice(a), a - n); });
  });
  return {
    undo: () => step(-1), redo: () => step(1), hear: f => { ears.add(f); tell(); },
    set: v => put(v, v.length),
    /** Text that came from outside: saved on another device, or in another tab. */
    take: v => { if (v !== H.L[H.i].v) { ta.value = v; push(v, at(), [v.length, v.length]); } },
    get touched() { return H.i > 0 || H.L.length > 1; },
    leave: y => { [H.L[H.i].a, H.L[H.i].b] = at(); H.y = y; },
    back: () => { const t = H.L[H.i]; if (t.v === ta.value) ta.setSelectionRange(t.a, t.b); return H.y; }
  };
}
