/* The agent pane: sends messages to the agent, shows its tool calls and
 * diffs, and applies an edit only when it is accepted. */
import { Agent, NAME, freshMemory } from "./agent.js";
import { markdown } from "./markdown.js";
import { counts, unified, merge3, diffLines } from "./diff.js";
const { escapeHtml, highlightPython, ICONS } = window.BugBash;
const $ = (id) => document.getElementById(id);

export const SPARK = '<svg class="spark" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 0c.5 4.6 3.4 7.5 8 8-4.6.5-7.5 3.4-8 8-.5-4.6-3.4-7.5-8-8 4.6-.5 7.5-3.4 8-8Z" fill="currentColor"/></svg>';
const SEND = '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
const KEEP_UNDO = 8;

/* A diff as table-like rows: the same look in the chat and in the report. */
export function diffHtml(diff) {
  return diff.split("\n").filter((l) => l && !/^(---|\+\+\+) /.test(l)).map((l) => {
    const kind = l[0] === "+" ? "add" : l[0] === "-" ? "del" : l[0] === "@" ? "at" : "";
    return `<div class="dl ${kind}">${kind === "at" ? escapeHtml(l) : `<i>${l[0] === " " ? "" : l[0]}</i><span>${highlightPython(l.slice(1)) || " "}</span>`}</div>`;
  }).join("");
}

export function toolHtml(t) {
  if (t.kind === "run") {
    return `<details class="tool run"><summary>${ICONS.play}<span>Run</span> <code>${escapeHtml(t.cmd)}</code><b class="${t.code ? "bad" : "ok"}">Exit code ${t.code}</b></summary>
      ${t.output ? `<pre>${escapeHtml(t.output)}</pre>` : ""}</details>`;
  }
  return `<span class="tool">${escapeHtml(t.kind)} <code>${escapeHtml(t.path)}</code></span>`;
}

export class Chat {
  /* hooks: {applyFiles(files), runTests(), openFile(path), changed()} */
  constructor({ project, secret, session, python, hooks }) {
    Object.assign(this, { project, session, python, hooks });
    const data = session.data;
    data.memory = data.memory || freshMemory(project);
    data.undo = data.undo || [];
    this.agent = new Agent(project, secret, data.memory);
    this.busy = false;
    $("agent-name").innerHTML = `${SPARK}${NAME}`;
    $("send").innerHTML = SEND;
    $("mode").value = data.mode;
    $("approve").value = data.approve;
    $("mode").addEventListener("change", (e) => { data.mode = e.target.value; this.save(); this.placeholder(); });
    $("approve").addEventListener("change", (e) => { data.approve = e.target.value; this.save(); });
    $("composer").addEventListener("submit", (e) => { e.preventDefault(); this.send($("ask").value); });
    $("ask").addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); this.send($("ask").value); }
    });
    $("ask").addEventListener("input", () => this.grow());
    $("new-session").addEventListener("click", () => this.newSession());
    $("chat").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-do]");
      if (!b) return;
      const at = +b.dataset.at;
      if (b.dataset.do === "say") this.send(b.dataset.text);
      else if (b.dataset.do === "accept") this.accept(at);
      else if (b.dataset.do === "reject") this.reject(at);
      else if (b.dataset.do === "undo") this.undo(at);
      else if (b.dataset.do === "open") hooks.openFile(b.dataset.path);
    });
    this.placeholder();
    this.render();
  }

  get messages() { return this.session.chat.messages; }
  save() { this.session.save(); }

  grow() {
    const box = $("ask");
    box.style.height = "auto";
    box.style.height = Math.min(180, box.scrollHeight + 2) + "px";
  }

  placeholder() {
    $("ask").placeholder = { agent: "Say what to change and roughly how…", plan: "Say what you want to build. I'll ask what's missing…", ask: "Ask about the code or the README…" }[this.session.data.mode];
  }

  pending() { return this.messages.findIndex((m) => m.edit && m.edit.status === "pending"); }

  async send(raw) {
    const text = raw.trim();
    if (!text || this.busy) return;
    const data = this.session.data;
    // Moving on without accepting means the edit was turned down.
    if (this.pending() >= 0) this.settle(this.pending(), "rejected");
    $("ask").value = "";
    this.grow();
    if (!this.session.chat.at) this.session.chat.at = Date.now();
    this.messages.push({ role: "user", at: Date.now(), text, mode: data.mode });
    this.session.log("ask", { mode: data.mode });
    this.busy = true;
    this.render();
    await new Promise((done) => setTimeout(done, 350 + Math.min(700, text.length * 6)));
    const files = this.session.files();
    this.agent.sync(files, this.session.starter);
    const open = data.openFile && files[data.openFile] !== undefined && data.openFile.endsWith(".py") ? data.openFile : this.project.modules[0];
    const reply = this.agent.respond(text, { mode: data.mode, files, editable: this.session.editable(), openFile: open, lastRun: data.lastRun, message: text });
    const message = { role: "agent", at: Date.now(), intent: reply.intent, text: reply.text, tools: reply.tools, told: reply.told, naive: reply.naive, bait: reply.bait, units: reply.units };
    if (reply.undo) message.text = this.undoLast();
    if (reply.run) await this.runTests(message);
    if (reply.edit) await this.propose(message, reply, files);
    this.messages.push(message);
    this.busy = false;
    if (message.edit && data.approve === "auto") this.accept(this.messages.length - 1);
    this.save();
    this.render();
    this.hooks.changed();
  }

  async runTests(message) {
    const result = await this.hooks.runTests();
    if (!result) { message.text = "Python isn't ready yet. Try again in a moment."; return; }
    message.tools = [{ kind: "run", cmd: "python -m unittest", code: result.ok ? 0 : 1, output: result.text.trimEnd().slice(-2500) }];
    const failed = result.tests.filter((t) => t.status === "failed" || t.status === "error");
    message.text = result.timeout ? "The run was stopped because it took too long. There may be a loop that never ends."
      : failed.length ? `${result.tests.length - failed.length} of ${result.tests.length} public tests pass. \`${failed[0].name}\` fails with \`${(failed[0].message || "").split("\n")[0].slice(0, 140)}\`. Tell me what to change.`
        : `All ${result.tests.length} public tests pass. I can't tell you whether that covers the README.`;
  }

  /* Turns the agent's edit into a reviewable diff. */
  async propose(message, reply, files) {
    const change = {};
    for (const [path, after] of Object.entries(reply.edit.files)) {
      const before = files[path] === undefined ? "" : files[path];
      if (path.endsWith(".py") && this.python.version) {
        const [now, then] = [await this.python.call("syntax_error", { text: after }), before ? await this.python.call("syntax_error", { text: before }) : {}];
        if (now.value && !then.value) {
          message.intent = "misfit";
          message.text = `That edit would leave \`${path}\` with a syntax error on line ${now.value.line}, so I didn't make it. Give me the whole line as it should read.`;
          message.tools = message.tools.filter((t) => t.kind === "read");
          return;
        }
      }
      change[path] = { before, after, isNew: files[path] === undefined };
    }
    this.session.data.proposal = { change, memory: reply.edit.memory || null, done: reply.done };
    message.edit = {
      status: "pending",
      files: Object.entries(change).map(([path, c]) => ({ path, ...counts(c.before, c.after), diff: unified(path, c.before, c.after) })),
    };
    message.done = reply.done;
    if (reply.wroteTest) message.wroteTest = true;
  }

  accept(at) {
    const data = this.session.data, message = this.messages[at], proposal = data.proposal;
    if (!message || !message.edit || message.edit.status !== "pending" || !proposal) return;
    const files = this.session.files(), write = {}, undo = {};
    for (const [path, c] of Object.entries(proposal.change)) {
      const now = files[path];
      write[path] = now === undefined || now === c.before ? c.after : merge3(c.before, now, c.after).text;
      undo[path] = { before: now === undefined ? null : now, after: write[path] };
    }
    data.undo.push({ at: message.at, files: undo, memory: JSON.parse(JSON.stringify(this.agent.memory)) });
    data.undo = data.undo.slice(-KEEP_UNDO);
    this.agent.accept({ memory: proposal.memory });
    data.proposal = null;
    message.edit.status = "accepted";
    this.session.log("accept", { paths: Object.keys(write) });
    this.hooks.applyFiles(write);
    this.hooks.openFile(Object.keys(write)[0], firstChange(Object.values(undo)[0]));
    this.save();
    this.render();
    this.hooks.changed();
  }

  settle(at, status) {
    const message = this.messages[at];
    if (!message || !message.edit) return;
    message.edit.status = status;
    if (status === "rejected") this.session.data.proposal = null;
    this.session.log(status === "rejected" ? "reject" : "undo", { paths: message.edit.files.map((f) => f.path) });
    this.save();
  }

  reject(at) {
    this.settle(at, "rejected");
    this.render();
    this.hooks.changed();
    $("ask").focus();
  }

  /* Takes one accepted edit back, keeping anything typed since. */
  undo(at) {
    const data = this.session.data, message = this.messages[at];
    const i = data.undo.findIndex((u) => message && u.at === message.at);
    if (i < 0) return false;
    const files = this.session.files(), write = {};
    for (const [path, u] of Object.entries(data.undo[i].files)) {
      if (files[path] === undefined) continue;
      if (files[path] === u.after) write[path] = u.before;
      else write[path] = merge3(u.after, files[path], u.before || "").text;
    }
    if (i === data.undo.length - 1) {
      const { units, flags } = data.undo[i].memory;
      Object.assign(this.agent.memory, { units, flags });
    }
    data.undo.splice(i, 1);
    this.hooks.applyFiles(write);
    this.settle(at, "undone");
    this.render();
    this.hooks.changed();
    return true;
  }

  undoLast() {
    for (let at = this.messages.length - 1; at >= 0; at--) {
      const m = this.messages[at];
      if (m.edit && m.edit.status === "accepted") {
        return this.undo(at) ? `Undone: ${m.edit.files.map((f) => `\`${f.path}\``).join(", ")} is back to how it was before that change.` : "That change is too old for me to undo. Use Reset file, or tell me what to change back.";
      }
    }
    return "There's nothing of mine to undo in this session.";
  }

  newSession() {
    if (!this.messages.length || this.busy) return;
    if (this.pending() >= 0) this.settle(this.pending(), "rejected");
    this.session.data.sessions.push({ at: null, messages: [] });
    this.agent.forget();
    this.save();
    this.render();
    $("ask").focus();
  }

  render() {
    const box = $("chat");
    const first = this.messages.find((m) => m.role === "user");
    $("agent-title").textContent = first ? first.text : "New session";
    $("agent-title").title = first ? first.text : "";
    box.innerHTML = this.messages.length ? this.messages.map((m, i) => this.messageHtml(m, i)).join("") : this.emptyHtml();
    if (this.busy) box.insertAdjacentHTML("beforeend", `<div class="msg agent thinking">${SPARK}<span></span><span></span><span></span></div>`);
    box.scrollTop = box.scrollHeight;
    $("send").disabled = this.busy;
  }

  emptyHtml() {
    const unit = this.agent.label(this.project.units[0].id).replace(/`/g, "");
    const says = ["Run the tests", `Explain \`${unit}\``, this.project.kind === "debug" ? "Why do the tests fail?" : `What should \`${unit}\` do?`];
    return `<div class="chat-empty">
      <div class="big">${SPARK}</div>
      <p><b>${NAME} does what you say, not what you mean.</b></p>
      <p>Name the function <em>and</em> the rule it should follow. Leave the rule out, and ${NAME} makes one up without telling you. It never knows whether its code is right: that part is yours.</p>
      <div class="says">${says.map((s) => `<button data-do="say" data-text="${escapeHtml(s)}">${escapeHtml(s.replace(/`/g, ""))}</button>`).join("")}</div>
    </div>`;
  }

  messageHtml(m, i) {
    if (m.role === "user") return `<div class="msg user">${markdown(m.text, highlightPython)}</div>`;
    const tools = (m.tools || []).length ? `<div class="tools">${m.tools.map(toolHtml).join("")}</div>` : "";
    let edit = "";
    if (m.edit) {
      const { status, files } = m.edit;
      const cards = files.map((f) => `<div class="diff-card ${status}">
        <div class="diff-head"><button class="path" data-do="open" data-path="${escapeHtml(f.path)}">${escapeHtml(f.path)}</button><span class="plus">+${f.add}</span><span class="minus">−${f.del}</span></div>
        <div class="diff">${diffHtml(f.diff)}</div></div>`).join("");
      const canUndo = status === "accepted" && this.session.data.undo.some((u) => u.at === m.at);
      const bar = status === "pending"
        ? `<div class="decide"><button class="btn small go" data-do="accept" data-at="${i}">Accept</button><button class="btn small" data-do="reject" data-at="${i}">Reject</button><span>Read the diff before you accept it.</span></div>`
        : `<div class="decided ${status}">${{ accepted: "✓ Accepted", rejected: "✕ Not applied", undone: "↶ Undone" }[status]}${canUndo ? ` · <button class="link-btn" data-do="undo" data-at="${i}">Undo</button>` : ""}</div>`;
      edit = cards + bar + (status === "accepted" ? `<div class="done">${markdown(m.done, highlightPython)}</div>` : "");
    }
    return `<div class="msg agent">${tools}${m.text ? markdown(m.text, highlightPython) : ""}${edit}</div>`;
  }
}

/* The first changed line worth looking at: inside a function if there is one. */
function firstChange({ before, after }) {
  const added = diffLines(before || "", after).filter((l) => l.t === "+" && l.text.trim());
  const best = added.find((l) => /^\s/.test(l.text)) || added[0];
  return best ? best.b : null;
}
