/* Shows the report saved by the workspace. */
import { fromBase64, loadReport, loadHistory } from "./session.js";
import { diffHtml, toolHtml, SPARK } from "./chat.js";
import { NAME } from "./agent.js";
import { markdown, inline } from "./markdown.js";
import { findFunction } from "./code.js";

const { escapeHtml, highlightPython, themeToggleHtml, applyTheme, ICONS } = window.BugBash;
const $ = (id) => document.getElementById(id);
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const passed = (t) => t.status === "passed" || t.status === "skipped";

const slug = (new URLSearchParams(location.search).get("p") || "").replace(/[^\w-]/g, "");
const catalog = window.BUGBASH_PROJECTS || [];
const report = loadReport(slug);
$("theme").innerHTML = themeToggleHtml();
applyTheme(document.documentElement.dataset.theme);
$("back").innerHTML = `${ICONS.back}Back to ${catalog.some((p) => p.slug === slug) ? "Project" : "projects"}`;
if (catalog.some((p) => p.slug === slug)) $("back").href = `project.html?p=${slug}`;

const time = (ms) => {
  const s = Math.round(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h}h ${m}m` : `${m}m ${s % 60}s`;
};
const date = (at) => new Date(at).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
const clock = (at) => new Date(at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
const tone = (share) => (share >= 0.8 ? "good" : share >= 0.5 ? "mid" : "low");

/* ------------------------------------------------------------------ top */
function banner() {
  const failing = report.behaviour.total - report.behaviour.passed;
  if (failing) {
    return `<div class="banner low"><span>${plural(failing, "hidden test")} still ${failing === 1 ? "fails" : "fail"}. Fix ${failing === 1 ? "it" : "them"} and submit again: only the latest report is kept.</span><a class="btn small" href="project.html?p=${slug}">Go back →</a></div>`;
  }
  const order = catalog.findIndex((p) => p.slug === slug);
  const next = [...catalog.slice(order + 1), ...catalog.slice(0, Math.max(0, order))].find((p) => !loadReport(p.slug));
  return `<div class="banner"><span>🎉 You made it! Every hidden test passes.${next ? ` Next up: <b>${escapeHtml(next.title)}</b>` : ""}</span>${next ? `<a class="btn small" href="project.html?p=${next.slug}">Go →</a>` : ""}</div>`;
}

function head() {
  const before = loadHistory(slug).slice(0, -1).map((h) => h.total);
  return `<h1>${escapeHtml(report.title)}</h1>
    <p class="meta">Python ${escapeHtml(report.python || "3")}<i>·</i>Submitted ${date(report.submittedAt)}<i>·</i>Time spent: ${time(report.timeMs)} of ${report.minutes}m${report.earlierMs >= 1000 ? `, plus ${time(report.earlierMs)} before the timer was reset` : ""}<i>·</i>Agent exchanges: ${report.exchanges}${before.length ? `<i>·</i>Earlier scores: ${before.slice(-5).join(", ")}` : ""}</p>`;
}

const PARTS = [
  ["Code behavior", "behaviour"], ["Code quality", "quality"], ["Judgment & direction", "direction"],
  ["First-hand verification", "verification"], ["Design reasoning", "reasoning"],
];

function overview() {
  return `<section class="card top-card"><div class="top-text">
      <div class="score ${tone(report.total / 100)}"><b>${report.total}</b><span>/ 100 pts</span></div>
      <p>${inline(report.summary)}</p>
      <table class="parts"><tbody>${PARTS.map(([name, key]) => `<tr><th scope="row"><a href="#${key}">${escapeHtml(name)}</a></th><td>${report[key].score}<span>/${report[key].max}</span></td></tr>`).join("")}</tbody></table>
    </div>${radar()}</section>`;
}

/* One series on five axes, each scaled to its own maximum. */
function radar() {
  const cx = 190, cy = 150, R = 96;
  const at = (i, r) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
  const ring = (share) => PARTS.map((_, i) => at(i, R * share).map((n) => n.toFixed(1)).join(",")).join(" ");
  const share = PARTS.map(([, key]) => report[key].score / report[key].max);
  const labels = PARTS.map(([name, key], i) => {
    const [x, y] = at(i, R + 16);
    const anchor = i === 0 ? "middle" : i < 3 ? "start" : "end";
    const words = i === 0 ? [name] : name.split(/ (?=\S+$)/);
    const top = i === 0 ? y - 16 : y - 6;
    return `<text x="${x.toFixed(1)}" y="${top.toFixed(1)}" text-anchor="${anchor}">${words.map((w, k) => `<tspan x="${x.toFixed(1)}" dy="${k ? 14 : 0}">${escapeHtml(w)}</tspan>`).join("")}<tspan class="val" x="${x.toFixed(1)}" dy="15">${report[key].score}/${report[key].max}</tspan></text>`;
  }).join("");
  return `<figure class="radar"><svg viewBox="0 0 380 300" role="img" aria-label="${PARTS.map(([name, key]) => `${name} ${report[key].score} of ${report[key].max}`).join(", ").replace(/&/g, "&amp;")}">
      ${[0.25, 0.5, 0.75, 1].map((s) => `<polygon class="ring" points="${ring(s)}"/>`).join("")}
      ${PARTS.map((_, i) => { const [x, y] = at(i, R); return `<line class="ring" x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`; }).join("")}
      <polygon class="area" points="${share.map((s, i) => at(i, R * s).map((n) => n.toFixed(1)).join(",")).join(" ")}"/>
      ${share.map((s, i) => { const [x, y] = at(i, R * s); return `<circle class="dot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4"/><circle class="hit" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="16" data-tip="${escapeHtml(`${PARTS[i][0]}: ${report[PARTS[i][1]].score} of ${report[PARTS[i][1]].max} (${Math.round(s * 100)}%)`)}"/>`; }).join("")}
      ${labels}</svg><div class="tip-box" hidden></div></figure>`;
}

const cardHead = (id, title, part, extra = "") => `<h2 id="${id}">${escapeHtml(title)} <span class="pts ${tone(part.score / part.max)}">${part.score}<i>/${part.max}</i></span>${extra}</h2>`;

/* ------------------------------------------------------------- sections */
function behaviour() {
  const b = report.behaviour;
  const failed = b.total - b.passed;
  const groups = [...new Set(b.tests.map((t) => t.group))];
  return `<section class="card">${cardHead("behaviour", "Code behavior", b)}
    <p class="lead">${b.passed} of ${b.total} passed</p>
    <div class="filters" role="group" aria-label="Filter tests">
      ${[["all", "All", b.total], ["failed", "Failed", failed], ["passed", "Passed", b.passed]].map(([key, name, n]) => `<button class="filter ${key === "all" ? "on" : ""}" data-filter="${key}">${name} <span>(${n})</span></button>`).join("")}</div>
    ${b.missed.length ? `<div class="missed"><b>Rules from the README that your code doesn't follow yet</b><ul>${b.missed.map((m) => `<li><code>${escapeHtml(m.unit)}</code> ${inline(m.text)}</li>`).join("")}</ul></div>` : ""}
    <div id="groups">${groups.map((g) => {
    const tests = b.tests.filter((t) => t.group === g);
    const ok = tests.filter(passed).length;
    return `<details class="group" ${ok < tests.length || groups.length < 3 ? "open" : ""}><summary><span class="chev">${ICONS.chev}</span>${escapeHtml(g)}<b class="${ok === tests.length ? "ok" : "bad"}">${ok}/${tests.length}</b></summary>
      ${tests.map((t) => `<div class="case ${passed(t) ? "pass" : "fail"}"><span class="ic">${passed(t) ? "✓" : "✕"}</span><div><span>${inline(t.title)}</span>${passed(t) ? "" : `<pre class="why">${escapeHtml(t.message.slice(0, 700))}</pre><button class="link-btn" data-code="${escapeHtml(t.id)}">Show the test</button>`}</div></div>`).join("")}</details>`;
  }).join("")}</div></section>`;
}

const bullets = (items) => `<ul class="notes">${items.map((n) => `<li class="${n.kind || ""}">${inline(n.text || n)}</li>`).join("")}</ul>`;

function quality() {
  const q = report.quality;
  const grade = q.grade && q.grade !== "NA" ? `<span class="grade ${q.grade}">Grade ${q.grade}</span>` : "";
  const debt = q.minutes ? `<p class="fine">Estimated clean-up: about ${plural(q.minutes, "minute")}.</p>` : "";
  return `<section class="card">${cardHead("quality", "Code quality", q, grade)}${bullets(q.notes)}${debt}</section>`;
}

function notesCard(title, part) {
  return `<section class="card">${cardHead(title.startsWith("J") ? "direction" : "verification", title, part)}${bullets(part.notes)}</section>`;
}

function reasoning() {
  const r = report.reasoning;
  return `<section class="card">${cardHead("reasoning", "Design reasoning", r)}${r.answers.map((a, i) => `<details class="answer" open><summary><span class="chev">${ICONS.chev}</span><b>Q${i + 1}</b> <span class="pts ${tone(a.score / 100)}">${a.score}<i>/100 pts</i></span></summary>
      <h4>Question</h4><p>${inline(a.question)}</p>
      <h4>Your answer</h4><p class="${a.answer ? "" : "muted"}">${a.answer ? inline(a.answer).replace(/\n/g, "<br>") : "No answer."}</p>
      <h4>Feedback</h4><p>${inline(a.feedback)}</p>
      <ul class="points">${a.checks.map((c) => `<li class="${c.ok ? "good" : "bad"}">${inline(c.label)}</li>`).join("")}</ul>
      <details class="model"><summary>Show a strong answer</summary><p>${inline(a.model)}</p></details></details>`).join("")}</section>`;
}

function assessor() {
  const f = report.fluency, a = report.assessor;
  const names = { A: "Strong", B: "Working", C: "Weak", NA: "Not enough to judge" };
  const share = report.authorship.mine + report.authorship.agent ? Math.round(report.authorship.share * 100) : null;
  return `<section class="card"><h2 id="assessor">How an assessor would read this</h2>
    <p class="fine">Hiring platforms now grade how you use an AI assistant as well as the code. This is that view of your session, worked out from the log with fixed rules.</p>
    <div class="fluency"><div class="flu-grade ${f.grade}"><b>${f.grade}</b><span>AI fluency<br>${names[f.grade]}</span></div>
      <div><p>${inline(f.text)}</p>${share === null ? "" : `<p class="fine">${share}% of the changed lines were written by ${NAME}, ${100 - share}% by you.</p>`}</div></div>
    ${f.grade === "NA" ? "" : `<div class="lanes">${f.lanes.map((l) => `<div class="lane"><span>${escapeHtml(l.name)}</span><span class="meter"><i style="width:${Math.round((l.value || 0) * 100)}%"></i></span><b>${l.value === null ? "–" : Math.round(l.value * 100) + "%"}</b></div>`).join("")}</div>`}
    <div class="two">${a.strengths.length ? `<div><h4>Strengths</h4>${bullets(a.strengths.map((text) => ({ kind: "good", text })))}</div>` : ""}${a.concerns.length ? `<div><h4>Concerns</h4>${bullets(a.concerns.map((text) => ({ kind: "bad", text })))}</div>` : ""}</div>
    ${a.asks.length ? `<h4>Expect to be asked</h4><ol class="asks">${a.asks.map((q) => `<li>${inline(q)}</li>`).join("")}</ol>` : ""}</section>`;
}

function changes() {
  const files = report.changes, add = files.reduce((n, c) => n + c.add, 0), del = files.reduce((n, c) => n + c.del, 0);
  return `<section class="card"><h2 id="changes">File changes <span class="plus">+${add}</span> <span class="minus">−${del}</span></h2>
    ${files.length ? files.map((c, i) => `<details class="file"><summary><span class="chev">${ICONS.chev}</span><span class="mod ${c.status}">${c.status}</span><code>${escapeHtml(c.path)}</code><span class="plus">+${c.add}</span><span class="minus">−${c.del}</span></summary>
      <div class="file-body"><button class="btn small copy" data-copy="${i}">Copy</button><div class="diff">${diffHtml(c.diff)}</div></div></details>`).join("") : '<p class="muted">Nothing changed.</p>'}</section>`;
}

function sessions() {
  const list = report.sessions;
  const body = list.length ? list.map((s, i) => {
    const asks = s.messages.filter((m) => m.role === "user"), replies = s.messages.filter((m) => m.role === "agent");
    const tools = replies.reduce((n, m) => n + (m.tools || []).length, 0);
    const minutes = s.messages.length ? Math.round((s.messages[s.messages.length - 1].at - s.messages[0].at) / 60000) : 0;
    const modes = [...new Set(asks.map((m) => m.mode))].map((m) => m[0].toUpperCase() + m.slice(1)).join(", ");
    return `<details class="session" ${i === 0 ? "open" : ""}><summary><span class="chev">${ICONS.chev}</span><b>${escapeHtml(asks[0] ? asks[0].text : "Session")}</b></summary>
      <dl>${[["Exchanges", asks.length], ["Duration", `${minutes} min`], ["Tool calls", tools], ["Model", NAME], ["Mode", modes], ["Approval", report.approve === "auto" ? "Auto-accept" : "Manual"], ["Started", date(s.messages[0].at)]].map(([k, v]) => `<div><dt>${k}</dt><dd>${escapeHtml(v)}</dd></div>`).join("")}</dl>
      <div class="transcript">${s.messages.map((m) => (m.role === "user"
        ? `<div class="turn you"><div class="who">You · ${clock(m.at)}</div>${markdown(m.text, highlightPython)}</div>`
        : `<div class="turn"><div class="who">${SPARK} ${NAME} · ${clock(m.at)}</div>${(m.tools || []).length ? `<details class="calls"><summary>${plural(m.tools.length, "tool call")}</summary><div class="tools">${m.tools.map(toolHtml).join("")}</div></details>` : ""}${m.text ? markdown(m.text, highlightPython) : ""}${m.edit ? editHtml(m) : ""}</div>`)).join("")}</div></details>`;
  }).join("") : `<p class="muted">${report.trimmed ? "The browser's storage was full, so the transcript wasn't kept." : `You didn't talk to ${NAME}.`}</p>`;
  return `<section class="card"><h2 id="sessions">Sessions</h2>${body}</section>`;
}

function editHtml(m) {
  const { status, files } = m.edit;
  return `${files.map((f) => `<details class="file"><summary><span class="chev">${ICONS.chev}</span><code>${escapeHtml(f.path)}</code><span class="plus">+${f.add}</span><span class="minus">−${f.del}</span></summary><div class="file-body"><div class="diff">${diffHtml(f.diff)}</div></div></details>`).join("")}
    <div class="decided ${status}">${{ accepted: "✓ You accepted this", rejected: "✕ You turned this down", undone: "↶ You undid this", pending: "Not decided" }[status]}</div>${status === "accepted" ? markdown(m.done, highlightPython) : ""}`;
}

/* ---------------------------------------------------------- interaction */
/* Browsers offer the clipboard only over https. The old way works without. */
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (_) {
    const box = document.createElement("textarea");
    box.value = text;
    box.style.cssText = "position: fixed; opacity: 0";
    document.body.append(box);
    box.select();
    const copied = document.execCommand("copy");
    box.remove();
    return copied;
  }
}

function wire() {
  const box = document.querySelector(".tip-box"), figure = document.querySelector(".radar");
  figure.addEventListener("pointermove", (e) => {
    const hit = e.target.closest("[data-tip]");
    box.hidden = !hit;
    if (!hit) return;
    const f = figure.getBoundingClientRect();
    box.textContent = hit.dataset.tip;
    box.style.left = `${e.clientX - f.left}px`;
    box.style.top = `${e.clientY - f.top - 14}px`;
  });
  figure.addEventListener("pointerleave", () => { box.hidden = true; });

  let hidden = null;
  $("report").addEventListener("click", async (e) => {
    const filter = e.target.closest("[data-filter]");
    if (filter) {
      document.querySelectorAll(".filter").forEach((b) => b.classList.toggle("on", b === filter));
      const want = { all: "", failed: ".fail", passed: ".pass" }[filter.dataset.filter];
      document.querySelectorAll(".group").forEach((g) => {
        let any = false;
        g.querySelectorAll(".case").forEach((c) => { const show = !want || c.matches(want); c.hidden = !show; any = any || show; });
        g.hidden = !any;
        if (want && any) g.open = true;
      });
      return;
    }
    const copy = e.target.closest("[data-copy]");
    if (copy) {
      copy.textContent = (await copyText(report.changes[+copy.dataset.copy].diff)) ? "Copied" : "Couldn't copy";
      setTimeout(() => { copy.textContent = "Copy"; }, 1500);
      return;
    }
    const code = e.target.closest("[data-code]");
    if (code) {
      if (!hidden) hidden = JSON.parse(fromBase64((await (await fetch(`assets/projects/${slug}.json`)).json()).secret)).hidden;
      const [file, cls, method] = code.dataset.code.split(".");
      const fn = findFunction(hidden[file + ".py"] || "", `${cls}.${method}`);
      const text = fn ? fn.text.split("\n").map((l) => l.slice(4)).join("\n") : "This test has changed since you submitted.";
      code.outerHTML = `<pre class="md-code"><code>${highlightPython(text)}</code></pre>`;
    }
  });
}

if (!report) {
  $("report").innerHTML = `<div class="report-empty"><h1>No report yet</h1><p class="muted">Submit the project, and its report appears here.</p>
    <a class="btn primary" href="${slug ? `project.html?p=${slug}` : "index.html#projects"}">Open the project</a></div>`;
} else {
  document.title = `${report.title}: ${report.total}/100 · Bug Bash`;
  $("report").innerHTML = [banner(), head(), overview(), behaviour(), quality(), notesCard("Judgment & direction", report.direction),
    notesCard("First-hand verification", report.verification), reasoning(), assessor(), changes(), sessions()].join("");
  wire();
}
