/* The code editor: a transparent textarea over highlighted text. Typing goes
 * through insertText so that the browser's own undo keeps working. */
const { escapeHtml, highlightPython } = window.BugBash;
const $ = (id) => document.getElementById(id);

const type = (text) => document.execCommand("insertText", false, text);

export class Editor {
  constructor({ onInput, onCursor }) {
    this.path = null;
    this.area = $("source");
    this.box = $("editor");
    this.onCursor = onCursor;
    this.area.addEventListener("input", () => { this.paint(); onInput(this.path, this.area.value); });
    ["keyup", "click", "select", "focus"].forEach((ev) => this.area.addEventListener(ev, () => this.cursor()));
    this.area.addEventListener("keydown", (e) => this.key(e));
  }

  show(path, text, readOnly) {
    this.path = path;
    if (this.area.value !== text) this.area.value = text;
    this.area.readOnly = readOnly;
    this.paint();
    this.cursor();
  }

  paint() {
    const text = this.area.value;
    // A trailing newline needs a visible character or the last line collapses.
    $("highlight").innerHTML = (this.path.endsWith(".py") ? highlightPython(text) : escapeHtml(text)) + "\n ";
    $("gutter").textContent = Array.from({ length: text.split("\n").length }, (_, i) => i + 1).join("\n") + "\n";
  }

  cursor() {
    const before = this.area.value.slice(0, this.area.selectionStart);
    this.onCursor(before.split("\n").length, before.length - before.lastIndexOf("\n"));
  }

  /* Scrolls to a line and flashes it. */
  reveal(line) {
    this.box.querySelectorAll(".line-flash").forEach((el) => el.remove());
    if (!line) { this.box.scrollTop = 0; return; }
    const height = parseFloat(getComputedStyle(this.area).lineHeight);
    const top = 12 + (line - 1) * height;
    const flash = document.createElement("div");
    flash.className = "line-flash";
    flash.style.top = top + "px";
    this.area.parentElement.appendChild(flash);
    this.box.scrollTop = Math.max(0, top - this.box.clientHeight / 3);
    setTimeout(() => flash.remove(), 2500);
  }

  key(e) {
    const area = this.area;
    if (area.readOnly) return;
    const { selectionStart: from, selectionEnd: to, value } = area;
    const lineStart = value.lastIndexOf("\n", from - 1) + 1;
    if (e.key === "Tab") {
      e.preventDefault();
      if (!e.shiftKey && !value.slice(from, to).includes("\n")) return type("    ");
      this.eachLine((line) => (e.shiftKey ? line.replace(/^ {1,4}/, "") : line ? "    " + line : line));
    } else if (e.key === "/" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      this.eachLine((line, all) => {
        const on = all.filter((l) => l.trim()).every((l) => /^\s*#/.test(l));
        return !line.trim() ? line : on ? line.replace(/^(\s*)# ?/, "$1") : line.replace(/^(\s*)/, "$1# ");
      });
    } else if (e.key === "Enter" && !e.shiftKey && !e.ctrlKey && !e.metaKey && from === to) {
      e.preventDefault();
      const line = value.slice(lineStart, from);
      const open = /[:([{]\s*(#.*)?$/.test(line);
      const leaves = /^\s*(return|raise|break|continue|pass)\b/.test(line);
      const indent = line.match(/^ */)[0];
      type("\n" + (open ? indent + "    " : leaves ? indent.slice(4) : indent));
    } else if (e.key === "Backspace" && from === to && from - lineStart >= 4 && !value.slice(lineStart, from).trim()) {
      // In leading spaces, delete back to the previous indent.
      e.preventDefault();
      area.setSelectionRange(from - ((from - lineStart) % 4 || 4), from);
      document.execCommand("delete");
    }
  }

  /* Rewrites every selected line and keeps the lines selected. */
  eachLine(change) {
    const area = this.area, value = area.value;
    const start = value.lastIndexOf("\n", area.selectionStart - 1) + 1;
    let end = value.indexOf("\n", Math.max(area.selectionStart, area.selectionEnd - 1));
    if (end < 0) end = value.length;
    const old = value.slice(start, end).split("\n");
    const next = old.map((l) => change(l, old)).join("\n");
    if (next === old.join("\n")) return;
    const single = area.selectionStart === area.selectionEnd;
    const caret = area.selectionStart + next.split("\n")[0].length - old[0].length;
    area.setSelectionRange(start, end);
    if (next) type(next); else document.execCommand("delete");
    if (single) area.setSelectionRange(Math.max(start, caret), Math.max(start, caret));
    else area.setSelectionRange(start, start + next.length);
  }
}
