/* The code editor: a transparent textarea over highlighted text. Whatever the
 * editor adds goes through insertText, so the browser handles it like typing. */
import { History, difference } from "./history.js";
import { typed, emptyPair, newLine, lineStart, lineEnd } from "./typing.js";
const { escapeHtml, highlightPython } = window.BugBash;

export class Editor {
  /* box: an .editor with a .gutter and a .code, which has a pre and a textarea. */
  constructor({ box, history = new History(), onInput, onCursor }) {
    Object.assign(this, { box, history, onInput, onCursor });
    this.area = box.querySelector("textarea");
    this.numbers = box.querySelector(".gutter");
    this.paper = box.querySelector(".code pre");
    this.here = document.createElement("div");
    this.here.className = "line-now hidden";
    this.paper.before(this.here);
    this.path = null;
    this.text = "";
    this.chosen = null;    // a selection that waits until the editor has the focus

    this.area.addEventListener("input", () => {
      this.history.record(this.path, this.text, this.area.value, this.area.selectionStart);
      this.changed();
    });
    this.area.addEventListener("beforeinput", (e) => this.before(e));
    this.area.addEventListener("keydown", (e) => this.key(e));
    this.area.addEventListener("focus", () => {
      const { chosen } = this;
      this.chosen = null;
      if (chosen && this.untouched === this.raw) this.select(...chosen);
      this.leaving = false;
      this.cursor();
    });
    this.area.addEventListener("blur", () => this.cursor());
    ["keyup", "click", "select"].forEach((ev) => this.area.addEventListener(ev, () => this.cursor()));
    const follow = () => {
      if (!this.area.isConnected) document.removeEventListener("selectionchange", follow);
      else if (this.focused) this.cursor();
    };
    document.addEventListener("selectionchange", follow);
  }

  get focused() { return document.activeElement === this.area; }
  focus() { this.area.focus({ preventScroll: true }); }

  /* Shows a file. If it's the same one as before with another text, the caret
   * stays where it was in the code. */
  show(path, text, readOnly) {
    const same = path === this.path, old = this.area.value, chosen = this.selection;
    this.path = path;
    this.text = text;
    if (old !== text) this.area.value = text;
    if (!same) this.select(0, 0);
    else if (old !== text) {
      const { at, out, put } = difference(old, text);
      this.select(...chosen.map((n) => (n <= at ? n : n < at + out.length ? at + put.length : n + put.length - out.length)));
    }
    this.area.readOnly = readOnly;
    this.paint();
    this.cursor();
  }

  /* Puts a whole new text in. Undo takes it back. */
  rewrite(text) {
    this.history.record(this.path, this.text, text);
    this.area.value = text;
    this.select(0, 0);
    this.changed();
  }

  changed() {
    this.text = this.area.value;
    this.paint();
    this.cursor();
    this.onInput(this.path, this.text);
  }

  paint() {
    // A trailing newline needs a visible character or the last line collapses.
    this.paper.innerHTML = (this.path.endsWith(".py") ? highlightPython(this.text) : escapeHtml(this.text)) + "\n ";
    this.lines = this.text.split("\n").length;
    this.number();
  }

  number() {
    const state = `${this.lines}/${this.focused ? this.line : ""}`;
    if (this.numbered === state) return;
    this.numbered = state;
    this.numbers.innerHTML = Array.from({ length: this.lines }, (_, i) => (this.focused && i + 1 === this.line ? `<b>${i + 1}</b>` : i + 1)).join("\n") + "\n";
  }

  /* ------------------------------------------------------------- caret */
  get selection() { return this.chosen || [this.area.selectionStart, this.area.selectionEnd]; }

  /* Some browsers move the focus along with the selection. So without the
   * focus it's only remembered, until somebody else selects something. */
  select(from, to) {
    const end = this.area.value.length, range = [Math.min(from, end), Math.min(to, end)];
    this.chosen = this.focused ? null : range;
    this.untouched = this.raw;
    if (this.focused) this.area.setSelectionRange(...range);
  }

  get raw() { return `${this.area.selectionStart}-${this.area.selectionEnd}`; }

  cursor() {
    const [from, to] = this.selection;
    const at = this.area.selectionDirection === "backward" ? from : to;
    this.line = this.text.slice(0, at).split("\n").length;
    this.here.classList.toggle("hidden", !this.focused || from !== to);
    this.over(this.here, this.line);
    this.column = at - lineStart(this.text, at) + 1;
    this.number();
    this.onCursor();
  }

  get height() { return parseFloat(getComputedStyle(this.area).lineHeight); }

  /* Lays an element over a line. */
  over(el, line) {
    el.style.top = `${4 + (line - 1) * this.height}px`;
    el.style.height = `${this.height}px`;
  }

  place() {
    const [from, to] = this.selection;
    return { top: this.box.scrollTop, left: this.box.scrollLeft, from, to };
  }

  restore({ top = 0, left = 0, from = 0, to = 0 } = {}) {
    this.select(from, to);
    this.cursor();
    this.box.scrollTop = top;
    this.box.scrollLeft = left;
  }

  /* Scrolls to a line and flashes it. */
  reveal(line) {
    this.box.querySelectorAll(".line-flash").forEach((el) => el.remove());
    const flash = document.createElement("div");
    flash.className = "line-flash";
    this.over(flash, line);
    this.paper.parentElement.append(flash);
    this.box.scrollTop = Math.max(0, (line - 1) * this.height - this.box.clientHeight / 3);
    this.box.scrollLeft = 0;
    const at = this.text.split("\n").slice(0, line - 1).join("\n").length + (line > 1 ? 1 : 0);
    this.select(at, at);
    this.cursor();
    setTimeout(() => flash.remove(), 2500);
  }

  /* Scrolls only if the caret's line can't be seen. */
  follow() {
    const top = (this.line - 1) * this.height, { scrollTop, clientHeight } = this.box;
    if (top < scrollTop || top > scrollTop + clientHeight - 3 * this.height) this.box.scrollTop = Math.max(0, top - clientHeight / 3);
  }

  /* ------------------------------------------------------------ typing */
  /* Replaces a part of the text as if it had been typed. */
  replace(start, end, text, from, to = from) {
    const { area } = this;
    if (start === end && !text) return;
    area.setSelectionRange(start, end);
    if (!(text ? document.execCommand("insertText", false, text) : document.execCommand("delete"))) {
      area.setRangeText(text, start, end, "end");
      area.dispatchEvent(new Event("input"));
    }
    area.setSelectionRange(from, to);
    this.cursor();
  }

  before(e) {
    if (e.inputType === "historyUndo" || e.inputType === "historyRedo") {
      e.preventDefault();
      this.step(e.inputType === "historyRedo" ? "redo" : "undo");
      return;
    }
    if (e.inputType !== "insertText" || e.isComposing || !e.data || e.data.length !== 1) return;
    const { selectionStart: from, selectionEnd: to, value } = this.area;
    const does = typed(value, from, to, e.data);
    if (!does) return;
    e.preventDefault();
    if (does.over) this.area.setSelectionRange(from + 1, from + 1);
    else this.replace(from, to, does.put, from + does.from, from + does.to);
  }

  step(which) {
    const back = !this.area.readOnly && this.history[which](this.path, this.text);
    if (!back) return;
    this.area.value = back.text;
    this.select(back.caret, back.caret);
    this.changed();
    this.follow();
  }

  key(e) {
    const { area } = this, { selectionStart: from, selectionEnd: to, value } = area;
    const mod = e.ctrlKey || e.metaKey, name = e.key.toLowerCase();
    // Tab indents, but after Escape it moves on, so that nobody is stuck here.
    if (e.key === "Tab" && this.leaving) return;
    if (e.key !== "Shift") this.leaving = e.key === "Escape";
    if (mod && !e.altKey && (name === "z" || name === "y")) {
      e.preventDefault();
      this.step(name === "y" || e.shiftKey ? "redo" : "undo");
      return;
    }
    if (area.readOnly) return;
    if (e.key === "Tab" && !mod && !e.altKey) {
      e.preventDefault();
      if (!e.shiftKey && !value.slice(from, to).includes("\n")) this.replace(from, to, "    ", from + 4);
      else this.eachLine((line) => (e.shiftKey ? line.replace(/^ {1,4}/, "") : line ? "    " + line : line));
    } else if (e.key === "/" && mod) {
      e.preventDefault();
      this.eachLine((line, all) => {
        const on = all.filter((l) => l.trim()).every((l) => /^\s*#/.test(l));
        return !line.trim() ? line : on ? line.replace(/^(\s*)# ?/, "$1") : line.replace(/^(\s*)/, "$1# ");
      });
    } else if (e.key === "Enter" && !e.shiftKey && !mod && !e.altKey && from === to && !e.isComposing) {
      e.preventDefault();
      const { put, caret } = newLine(value, from);
      this.replace(from, to, put, from + caret);
    } else if (e.key === "Backspace" && !mod && !e.altKey && from === to) {
      const start = lineStart(value, from);
      if (emptyPair(value, from)) {
        e.preventDefault();
        this.replace(from - 1, from + 1, "", from - 1);
      } else if (from - start >= 4 && !value.slice(start, from).trim()) {
        // In leading spaces, delete back to the previous indent.
        const back = from - ((from - start) % 4 || 4);
        e.preventDefault();
        this.replace(back, from, "", back);
      }
    } else if (e.altKey && !mod && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
      e.preventDefault();
      this[e.shiftKey ? "copyLines" : "moveLines"](e.key === "ArrowDown");
      this.follow();
    }
  }

  /* The lines that the selection touches. */
  get block() {
    const { selectionStart: from, selectionEnd: to, value } = this.area;
    return { value, from, to, start: lineStart(value, from), end: lineEnd(value, Math.max(from, to - 1)) };
  }

  /* Rewrites every selected line and keeps the lines selected. */
  eachLine(change) {
    const { value, from, to, start, end } = this.block;
    const old = value.slice(start, end).split("\n"), next = old.map((l) => change(l, old)), text = next.join("\n");
    if (text === old.join("\n")) return;
    const caret = Math.max(start, from + next[0].length - old[0].length);
    this.replace(start, end, text, ...(from === to ? [caret] : [start, start + text.length]));
  }

  moveLines(down) {
    const { value, from, to, start, end } = this.block, block = value.slice(start, end);
    if (down ? end === value.length : !start) return;
    if (down) {
      const next = value.slice(end + 1, lineEnd(value, end + 1)), by = next.length + 1;
      this.replace(start, end + by, `${next}\n${block}`, from + by, to + by);
    } else {
      const above = lineStart(value, start - 1), before = value.slice(above, start - 1), by = before.length + 1;
      this.replace(above, end, `${block}\n${before}`, from - by, to - by);
    }
  }

  copyLines(down) {
    const { value, from, to, start, end } = this.block, by = down ? end - start + 1 : 0;
    this.replace(end, end, "\n" + value.slice(start, end), from + by, to + by);
  }
}
