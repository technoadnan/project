/* The editor area: one or two groups of tabs, as in VS Code. A tab can be
 * dragged along its bar, into the other group, or to a side of the editor,
 * which splits it. Files can be dragged in from the explorer. */
import { Editor } from "./editor.js";
import { History } from "./history.js";
import { Drag } from "./drag.js";
import { diffHtml } from "./chat.js";
import { markdown } from "./markdown.js";
import { unified } from "./diff.js";
const { escapeHtml, highlightPython, ICONS } = window.BugBash;

const MOST = 2, STACK_BELOW = 640, EDGE = 44;
const TWO = '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16"/></svg>';
const ONE = '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 8v8" stroke-dasharray="2.6 2.6"/></svg>';

const isDiff = (id) => id.startsWith("diff:");
const realPath = (id) => (isDiff(id) ? id.slice(5) : id);
const nameOf = (id) => realPath(id).split("/").pop();
const within = (box, x, y) => x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;

export class Groups {
  /* documents: {path: draw(element)} for files with a look of their own.
   * hooks: edited(path), switched(), cursor(line, column), reset(path),
   * dragging(), empty() for what an empty editor says. */
  constructor({ root, session, icon, documents, hooks }) {
    Object.assign(this, { root, session, icon, documents, hooks });
    this.data = session.data;
    this.history = new History();
    this.views = new Map();
    this.bar = document.createElement("div");
    this.bar.className = "resizer between";
    this.bar.title = "Drag to resize · double-click for two equal halves";
    this.bar.addEventListener("pointerdown", (e) => this.resize(e));
    this.bar.addEventListener("dblclick", () => { this.data.split = 0.5; this.session.save(); this.fit(); });
    this.zone = document.createElement("div");
    this.zone.className = "drop-zone hidden";
    root.append(this.zone);
    this.drag = new Drag({
      pick: (el) => this.pick(el),
      begin: (item) => { if (!item.from) hooks.dragging(); else this.tabOf(item.from, item.id).classList.add("moving"); },
      over: (x, y, item) => this.over(x, y, item),
      drop: (item, place, copy) => this.drop(item, place, copy),
      end: () => this.endDrag(),
    });
    this.tidy();
    this.render();
    new ResizeObserver(() => { this.fit(); this.mark(); }).observe(root);
  }

  /* ------------------------------------------------------------- state */
  get group() { return this.data.groups[this.data.focus]; }
  focusOn(g) { this.data.focus = Math.max(0, this.data.groups.indexOf(g)); }

  /* Forgets tabs of files that are gone, and groups without tabs. */
  tidy() {
    const { data, session } = this, focused = this.group;
    for (const g of data.groups) {
      g.tabs = g.tabs.filter((id) => session.exists(realPath(id)));
      if (!g.tabs.includes(g.open)) g.open = g.tabs[0] || null;
    }
    const used = data.groups.filter((g) => g.tabs.length);
    data.groups = used.length ? used.slice(0, MOST) : data.groups.slice(0, 1);
    this.focusOn(focused);
  }

  isPreview(id) { return /\.md$/.test(id) && !isDiff(id) && !this.documents[id] && !this.data.source[id]; }
  isDocument(id) { return isDiff(id) || this.isPreview(id) || !!this.documents[id]; }

  /* --------------------------------------------------- opening, closing */
  /* A file that is open already comes to the front where it is. */
  open(id, line) {
    if (!this.session.exists(realPath(id))) return;
    const { groups } = this.data, here = this.group;
    const g = here.tabs.includes(id) ? here : groups.find((x) => x.tabs.includes(id)) || here;
    if (line && /\.md$/.test(id)) this.data.source[id] = true;
    if (!g.tabs.includes(id)) g.tabs.splice(g.tabs.indexOf(g.open) + 1, 0, id);
    this.session.log("open", { path: realPath(id) });
    this.show(g, id, line);
  }

  show(g, id, line) {
    this.leave(g);
    g.open = id;
    this.focusOn(g);
    this.session.save();
    this.render(line);
  }

  close(g, id) {
    const at = g.tabs.indexOf(id), view = this.view(g);
    if (at < 0) return;
    this.leave(g);
    g.tabs.splice(at, 1);
    // The one that was used last comes back, as in VS Code.
    if (g.open === id) g.open = view.used.filter((x) => g.tabs.includes(x)).pop() || g.tabs[Math.min(at, g.tabs.length - 1)] || null;
    this.tidy();
    this.session.save();
    this.render();
  }

  /* Edits from elsewhere: the agent's, or a file that is reset. */
  write(files) {
    for (const [path, text] of Object.entries(files)) {
      const before = this.session.exists(path) ? this.session.text(path) : null;
      this.session.setText(path, text);
      if (before === null || !this.session.exists(path)) this.history.forget(path);
      else this.history.record(path, before, this.session.text(path));
    }
    this.tidy();
    this.session.save();
    this.render();
  }

  toggleSplit() {
    const { data } = this;
    if (data.groups.length < MOST) {
      if (!this.group.open) return;
      this.drop({ id: this.group.open, from: this.group }, { side: "after" }, true);
    } else {
      const [first, second] = data.groups, open = this.group.open;
      this.leave(first);
      second.tabs.forEach((id) => { if (!first.tabs.includes(id)) { first.tabs.push(id); this.carry(second, first, id); } });
      first.open = open;
      data.groups = [first];
      data.focus = 0;
      this.session.save();
      this.render();
    }
    this.focusEditor(this.group);
  }

  /* ------------------------------------------------------------- views */
  view(g) {
    if (this.views.has(g)) return this.views.get(g);
    const el = document.getElementById("group").content.firstElementChild.cloneNode(true);
    const find = (selector) => el.querySelector(selector);
    const view = {
      el, tabs: find(".ed-tabs"), line: find(".drop-line"), tool: find(".split"), crumbs: find(".breadcrumbs"), path: find(".bc-path"), locked: find(".ro"),
      toggle: find(".view-toggle"), reset: find(".reset-file"), box: find(".editor"), doc: find(".doc-view"), empty: find(".editor-empty"),
      shown: null, places: new Map(), used: [],
    };
    view.editor = new Editor({
      box: view.box, history: this.history,
      onInput: (path, text) => this.typed(view, path, text),
      onCursor: () => { if (this.group === g) this.tell(); },
    });
    this.views.set(g, view);
    const enter = () => {
      if (this.group === g || !this.data.groups.includes(g)) return;
      this.focusOn(g);
      this.session.save();
      this.mark();
      this.tell();
      this.hooks.switched();
    };
    el.addEventListener("pointerdown", enter);
    el.addEventListener("focusin", enter);
    view.tool.addEventListener("click", () => this.toggleSplit());
    view.toggle.addEventListener("click", () => {
      this.data.source[g.open] = !this.data.source[g.open];
      this.session.save();
      view.shown = null;
      view.places.delete(g.open);
      this.render();
    });
    view.reset.addEventListener("click", () => this.hooks.reset(realPath(g.open)));
    this.listen(g, view);
    return view;
  }

  listen(g, view) {
    const { tabs } = view, tabAt = (e) => e.target.closest(".ed-tab");
    this.drag.watch(tabs);
    // The mouse opens a tab as soon as it's pressed, so it can be dragged on from there.
    let mouse = false;
    tabs.addEventListener("pointerdown", (e) => {
      const tab = tabAt(e);
      mouse = e.pointerType === "mouse";
      if (tab && mouse && e.button === 0 && !e.target.closest(".x") && g.open !== tab.dataset.tab) this.choose(g, tab.dataset.tab);
    });
    tabs.addEventListener("mousedown", (e) => { if (tabAt(e)) e.preventDefault(); });
    tabs.addEventListener("click", (e) => {
      const tab = tabAt(e);
      if (!tab) return;
      if (e.target.closest(".x")) { this.close(g, tab.dataset.tab); return; }
      if (g.open !== tab.dataset.tab) this.choose(g, tab.dataset.tab);
      if (mouse) this.focusEditor(g);    // on a phone this would bring up the keyboard
    });
    tabs.addEventListener("auxclick", (e) => { const tab = tabAt(e); if (tab && e.button === 1) this.close(g, tab.dataset.tab); });
    tabs.addEventListener("wheel", (e) => {
      if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY) || tabs.scrollWidth <= tabs.clientWidth) return;
      e.preventDefault();
      tabs.scrollLeft += e.deltaY;
    }, { passive: false });
    tabs.addEventListener("keydown", (e) => this.tabKey(e, g));
  }

  /* A tab that is picked opens where it is, even if the other group has it, too. */
  choose(g, id) {
    this.session.log("open", { path: realPath(id) });
    this.show(g, id);
  }

  focusEditor(g) {
    const view = this.views.get(g);
    if (g.open && !this.isDocument(g.open)) view.editor.focus();
  }

  /* Remembers where a file was scrolled to before another one is shown. */
  leave(g) {
    const view = this.view(g);
    if (!view.shown) return;
    view.places.set(view.shown, view.box.classList.contains("hidden") ? { top: view.doc.scrollTop } : view.editor.place());
  }

  carry(from, to, id) {
    this.leave(from);
    const place = this.view(from).places.get(id);
    if (place) this.view(to).places.set(id, place);
  }

  /* ----------------------------------------------------------- drawing */
  render(line) {
    const { groups } = this.data;
    for (const [g, view] of this.views) if (!groups.includes(g)) { view.el.remove(); this.views.delete(g); }
    const els = groups.map((g) => this.view(g).el);
    // A group that stays is never moved in the page, or it would lose its scroll position.
    if (!els[0].isConnected) this.root.prepend(els[0]);
    if (els[1] && !els[1].isConnected) els[0].after(els[1]);
    if (els[1]) els[0].after(this.bar); else this.bar.remove();
    this.fit();
    this.mark();
    for (const g of groups) {
      this.drawTabs(g);
      this.drawBar(g);
      this.drawBody(g, g === this.group ? line : undefined);
    }
    this.hooks.switched();
  }

  fit() {
    const { groups, split } = this.data;
    this.stacked = this.root.clientWidth < STACK_BELOW;
    this.root.classList.toggle("stacked", this.stacked);
    this.bar.classList.toggle("row", this.stacked);
    groups.forEach((g, i) => { this.view(g).el.style.flexGrow = groups.length < 2 ? 1 : i ? 1 - split : split; });
  }

  mark() {
    const { groups } = this.data, two = groups.length > 1;
    this.root.classList.toggle("halves", two);
    for (const g of groups) {
      const view = this.view(g), what = two ? "Back to one editor" : this.stacked ? "Split the editor (Ctrl+\\)" : "Split the editor to the right (Ctrl+\\)";
      view.el.classList.toggle("on", g === this.group);
      if (view.tool.title === what) continue;
      view.tool.innerHTML = two ? ONE : TWO;
      view.tool.title = what;
      view.tool.setAttribute("aria-label", what);
    }
  }

  tabOf(g, id) { return [...this.view(g).tabs.children].find((el) => el.dataset.tab === id); }

  /* Tabs that stay are kept as they are, so the pointer, the focus and the
   * scroll position stay with them. */
  drawTabs(g) {
    if (this.drag.active) return;
    const view = this.view(g), { tabs } = view, { session } = this;
    const focused = tabs.contains(document.activeElement) ? document.activeElement.dataset.tab : null;
    const old = new Map([...tabs.children].map((el) => [el.dataset.tab, el]));
    for (const [id, el] of old) if (!g.tabs.includes(id)) el.remove();
    g.tabs.forEach((id, i) => {
      const path = realPath(id), name = nameOf(id), on = id === g.open, plain = !isDiff(id) && !this.isPreview(id);
      const label = isDiff(id) ? `${name} (changes)` : this.isPreview(id) ? `Preview ${name}` : name;
      const twin = path.includes("/") && g.tabs.some((other) => other !== id && nameOf(other) === name);
      const edited = !isDiff(id) && session.text(path) !== session.starter[path];
      const html = `${this.icon(path)}<span class="nm">${escapeHtml(label)}${twin ? ` <small>${escapeHtml(path.split("/").slice(-2, -1)[0])}</small>` : ""}</span>${edited ? '<span class="mod" title="Edited">●</span>' : ""}
        <button class="x" tabindex="-1" aria-label="Close ${escapeHtml(name)}">×</button>`;
      let el = old.get(id);
      if (!el) {
        el = document.createElement("div");
        el.dataset.tab = id;
        el.title = path;
        el.setAttribute("role", "tab");
      }
      if (el.drawn !== html) { el.innerHTML = html; el.drawn = html; }
      el.className = `ed-tab${on ? " on" : ""}${plain ? "" : " locked"}`;
      el.setAttribute("aria-selected", on);
      el.tabIndex = on ? 0 : -1;
      if (tabs.children[i] !== el) tabs.insertBefore(el, tabs.children[i] || null);
    });
    if (focused && document.activeElement.dataset.tab !== focused) { const el = this.tabOf(g, focused); if (el) el.focus({ preventScroll: true }); }
    if (view.front === g.open) return;
    view.front = g.open;
    view.used = [...view.used.filter((id) => id !== g.open), g.open];
    const front = g.open && this.tabOf(g, g.open);
    if (front) this.scrollTo(tabs, front);
  }

  scrollTo(tabs, el) {
    const left = el.offsetLeft - tabs.offsetLeft;
    if (left < tabs.scrollLeft) tabs.scrollLeft = left;
    else if (left + el.offsetWidth > tabs.scrollLeft + tabs.clientWidth) tabs.scrollLeft = left + el.offsetWidth - tabs.clientWidth;
  }

  drawBar(g) {
    const view = this.view(g), id = g.open, { session } = this;
    view.crumbs.classList.toggle("hidden", !id);
    if (!id) return;
    const path = realPath(id), own = !!this.documents[path];
    const html = path.split("/").map((part, i, all) => (i === all.length - 1 ? `<b>${this.icon(path)}${escapeHtml(part)}</b>` : `${escapeHtml(part)}<span class="bc-sep">›</span>`)).join("");
    if (view.path.drawn !== html) { view.path.innerHTML = html; view.path.drawn = html; }
    view.locked.innerHTML = ICONS.lock + (/(^|\/)test_/.test(path) ? " Provided tests are read-only" : " Read-only");
    view.locked.classList.toggle("hidden", !session.isLocked(path) || this.isDocument(id));
    view.toggle.classList.toggle("hidden", !/\.md$/.test(path) || isDiff(id) || own);
    view.toggle.textContent = this.data.source[id] ? "Preview" : "View source";
    view.reset.classList.toggle("hidden", session.text(path) === session.starter[path] || own);
    view.reset.textContent = session.isNew(path) ? "Delete file" : isDiff(id) ? "Discard changes" : "Reset file";
  }

  drawBody(g, line) {
    const view = this.view(g), { editor, doc } = view, id = g.open, path = id && realPath(id), { session } = this;
    const fresh = view.shown !== id, asDoc = !!id && this.isDocument(id);
    const place = fresh ? view.places.get(id) : asDoc ? { top: doc.scrollTop } : null;
    view.shown = id;
    view.box.classList.toggle("hidden", !id || asDoc);
    doc.classList.toggle("hidden", !asDoc);
    view.empty.classList.toggle("hidden", !!id);
    if (!id) view.empty.innerHTML = this.hooks.empty();
    else if (asDoc) {
      if (fresh) doc.innerHTML = "";
      if (isDiff(id)) {
        const diff = unified(path, session.starter[path] || "", session.text(path) || "");
        doc.innerHTML = `<div class="diff full">${diff ? diffHtml(diff) : '<p class="muted">No changes.</p>'}</div>`;
      } else if (this.documents[path]) this.documents[path](doc);
      else doc.innerHTML = `<article class="md">${markdown(session.text(path), highlightPython)}</article>`;
      doc.scrollTop = place ? place.top : 0;
    } else {
      editor.show(path, session.text(path), session.isLocked(path));
      if (line) editor.reveal(line);
      else if (fresh) editor.restore(place || undefined);
    }
    if (g === this.group) this.tell();
  }

  /* The place in the status bar. */
  tell() {
    const { open } = this.group, view = this.views.get(this.group);
    if (!open || this.isDocument(open)) this.hooks.cursor(null);
    else if (view && view.editor) this.hooks.cursor(view.editor.line, view.editor.column);
  }

  /* Everything that shows a file, after its text has changed. */
  redraw(path, except) {
    for (const g of this.data.groups) {
      this.drawTabs(g);
      if (!g.open || realPath(g.open) !== path) continue;
      this.drawBar(g);
      if (this.view(g) !== except) this.drawBody(g);
    }
  }

  typed(view, path, text) {
    this.session.setText(path, text);
    this.session.log("edit", { path });
    this.redraw(path, view);
    this.hooks.edited(path);
  }

  /* ---------------------------------------------------------- dragging */
  pick(el) {
    const tab = el.closest(".ed-tab"), file = el.closest("[data-path], [data-diff]");
    if (el.closest(".x") || (!tab && !file)) return null;
    const id = tab ? tab.dataset.tab : file.dataset.path || (this.documents[file.dataset.diff] ? file.dataset.diff : "diff:" + file.dataset.diff);
    const from = tab ? this.data.groups.find((g) => this.view(g).tabs.contains(tab)) : null;
    return { id, from, html: `${this.icon(realPath(id))}<span>${escapeHtml(nameOf(id))}</span>` };
  }

  /* Where something would go if it were dropped here, and a mark that shows it. */
  over(x, y, item) {
    const { groups } = this.data;
    let place = null, zone = null, mark = null;
    for (const g of groups) {
      const view = this.view(g), row = view.tabs.parentElement.getBoundingClientRect(), all = view.el.getBoundingClientRect();
      if (within({ left: row.left, right: row.right, top: row.top - 12, bottom: row.bottom + 4 }, x, y)) {
        const { tabs } = view, box = tabs.getBoundingClientRect();
        if (x < box.left + EDGE) tabs.scrollLeft -= Math.ceil((box.left + EDGE - x) / 5);
        else if (x > box.right - EDGE) tabs.scrollLeft += Math.ceil((x - box.right + EDGE) / 5);
        const boxes = [...tabs.children].map((el) => el.getBoundingClientRect());
        let index = boxes.findIndex((b) => x < b.left + b.width / 2);
        if (index < 0) index = boxes.length;
        const at = index < boxes.length ? boxes[index].left : boxes.length ? boxes[boxes.length - 1].right : box.left;
        place = { group: g, index };
        mark = { view, left: Math.min(Math.max(at, box.left), box.right) - row.left };
      } else if (within(all, x, y)) {
        if (groups.length < MOST && g.tabs.length) {
          const part = this.stacked ? (y - row.bottom) / (all.bottom - row.bottom) : (x - all.left) / all.width;
          const side = part < 1 / 3 ? "before" : part > 2 / 3 ? "after" : null;
          if (side) {
            place = { side };
            zone = this.half(row.bottom, all, side);
          }
        }
        if (!place && item.from !== g) {
          place = { group: g };
          zone = { left: all.left, top: row.bottom, right: all.right, bottom: all.bottom };
        }
      }
    }
    this.showMarks(zone, mark);
    return place;
  }

  half(top, all, side) {
    const [x, y] = [(all.left + all.right) / 2, (top + all.bottom) / 2];
    if (this.stacked) return { left: all.left, right: all.right, top: side === "before" ? top : y, bottom: side === "before" ? y : all.bottom };
    return { top, bottom: all.bottom, left: side === "before" ? all.left : x, right: side === "before" ? x : all.right };
  }

  showMarks(zone, mark) {
    const base = this.root.getBoundingClientRect();
    this.zone.classList.toggle("hidden", !zone);
    if (zone) Object.assign(this.zone.style, { left: `${zone.left - base.left}px`, top: `${zone.top - base.top}px`, width: `${zone.right - zone.left}px`, height: `${zone.bottom - zone.top}px` });
    for (const view of this.views.values()) {
      view.line.classList.toggle("hidden", !mark || mark.view !== view);
      if (mark && mark.view === view) view.line.style.left = `${mark.left - 1}px`;
    }
  }

  drop({ id, from }, place, copy) {
    const { data } = this, before = this.positions();
    let to = place.group;
    if (place.side) {
      // The only tab stays where it is, or there would be nothing to split.
      copy = copy || (from && from.tabs.length === 1);
      to = { tabs: [], open: null };
      if (place.side === "before") data.groups.unshift(to); else data.groups.push(to);
    }
    let index = place.index === undefined ? to.tabs.length : place.index;
    if (from) this.carry(from, to, id);
    const at = to.tabs.indexOf(id);
    if (at >= 0) { to.tabs.splice(at, 1); if (at < index) index--; }
    to.tabs.splice(index, 0, id);
    if (from && from !== to && !copy) {
      this.leave(from);
      const i = from.tabs.indexOf(id);
      from.tabs.splice(i, 1);
      if (from.open === id) from.open = this.view(from).used.filter((x) => from.tabs.includes(x)).pop() || from.tabs[Math.min(i, from.tabs.length - 1)] || null;
      this.focusOn(to);
      this.tidy();
    }
    if (!from) this.session.log("open", { path: realPath(id) });
    this.show(to, id);
    this.slide(before, id);
  }

  endDrag() {
    this.showMarks(null, null);
    this.root.querySelectorAll(".ed-tab.moving").forEach((el) => el.classList.remove("moving"));
    this.data.groups.forEach((g) => this.drawTabs(g));
  }

  /* The tabs that made room glide to their new places. */
  positions() {
    return new Map(this.data.groups.flatMap((g) => [...this.view(g).tabs.children].map((el) => [el, el.getBoundingClientRect().left])));
  }

  slide(before, id) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (const [el, left] of before) {
      if (!el.isConnected || el.dataset.tab === id) continue;
      const by = left - el.getBoundingClientRect().left;
      if (Math.abs(by) > 1) el.animate([{ transform: `translateX(${by}px)` }, { transform: "none" }], { duration: 140, easing: "ease-out" });
    }
  }

  /* ---------------------------------------------------------- keyboard */
  tabKey(e, g) {
    const el = e.target;
    if (!el.classList.contains("ed-tab") || e.ctrlKey || e.metaKey || e.altKey) return;
    const id = el.dataset.tab, at = g.tabs.indexOf(id), step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    const other = this.data.groups.find((x) => x !== g);
    if (step && e.shiftKey) {
      const next = at + step, first = this.data.groups[0] === g;
      if (g.tabs[next] !== undefined) this.drop({ id, from: g }, { group: g, index: step > 0 ? next + 1 : next });
      else if (other && (step > 0) === first) this.drop({ id, from: g }, { group: other, index: step > 0 ? 0 : other.tabs.length });
      const tab = this.tabOf(this.group, id);
      if (tab) tab.focus();
    } else if (step || e.key === "Home" || e.key === "End") {
      const next = step ? (at + step + g.tabs.length) % g.tabs.length : e.key === "Home" ? 0 : g.tabs.length - 1;
      this.tabOf(g, g.tabs[next]).focus();
    } else if (e.key === "Enter" || e.key === " ") {
      this.choose(g, id);
      this.focusEditor(g);
    } else if (e.key === "Delete") {
      this.close(g, id);
      const tab = this.data.groups.includes(g) && g.open && this.tabOf(g, g.open);
      if (tab) tab.focus(); else this.focusEditor(this.group);
    } else return;
    e.preventDefault();
  }

  /* ------------------------------------------------------------- sizes */
  resize(e) {
    if (e.button !== 0) return;
    e.preventDefault();
    const { bar } = this, box = this.root.getBoundingClientRect();
    bar.setPointerCapture(e.pointerId);
    bar.classList.add("drag");
    document.body.classList.add("resizing");
    const move = (ev) => {
      const at = this.stacked ? (ev.clientY - box.top) / box.height : (ev.clientX - box.left) / box.width;
      this.data.split = Math.round(1000 * Math.min(0.82, Math.max(0.18, at))) / 1000;
      this.fit();
    };
    const up = () => {
      bar.classList.remove("drag");
      document.body.classList.remove("resizing");
      ["pointerup", "pointercancel"].forEach((ev) => bar.removeEventListener(ev, up));
      bar.removeEventListener("pointermove", move);
      this.session.save();
    };
    bar.addEventListener("pointermove", move);
    ["pointerup", "pointercancel"].forEach((ev) => bar.addEventListener(ev, up));
  }
}
