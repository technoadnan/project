/* Panes: explorer on the left, agent on the right, panel at the bottom.
 * Each can be resized, dragged shut, or toggled. On narrow screens the side
 * panes open as drawers over the code. */
const { load, save } = window.BugBash;
const $ = (id) => document.getElementById(id);

const DEFAULTS = { files: 230, agent: 384, panel: 0 };
const DRAWER_BELOW = { files: 820, agent: 1080 };
const LIMITS = { files: [150, 420], agent: [270, 760] };

export class Layout {
  /* open: {files, agent, panel}, kept by the caller and saved with onChange. */
  constructor({ open, icons, onChange, badge }) {
    this.open = open;
    this.icons = icons;
    this.onChange = onChange;
    this.badge = badge;
    this.drawer = null;
    this.sizes = Object.assign({}, DEFAULTS, load("studio-layout", {}));
    document.addEventListener("click", (e) => {
      const button = e.target.closest("[data-toggle]");
      if (button) { e.preventDefault(); this.toggle(button.dataset.toggle); }
    });
    $("main").addEventListener("pointerdown", () => { if (this.drawer) { this.drawer = null; this.apply(); } });
    window.addEventListener("resize", () => this.apply());
    document.querySelectorAll("[data-resize]").forEach((handle) => this.makeResizer(handle));
    this.apply();
  }

  /* Not innerWidth: on a phone that grows with anything that sticks out. */
  isDrawer(which) { return which in DRAWER_BELOW && document.documentElement.clientWidth < DRAWER_BELOW[which]; }
  shown(which) { return this.isDrawer(which) ? this.drawer === which : this.open[which]; }

  toggle(which, force) {
    const next = force === undefined ? !this.shown(which) : force;
    if (this.isDrawer(which)) this.drawer = next ? which : this.drawer === which ? null : this.drawer;
    else { this.open[which] = next; this.onChange(); }
    this.apply();
  }

  apply() {
    const cols = ["48px"];
    for (const which of ["files", "agent"]) {
      const visible = this.shown(which), drawer = this.isDrawer(which);
      $(which).classList.toggle("hidden", !visible);
      $(which).classList.toggle("overlay", visible && drawer);
      document.querySelector(`[data-resize="${which}"]`).classList.toggle("hidden", !visible || drawer);
      const docked = visible && !drawer;
      if (which === "files") cols.push(...(docked ? [`${this.sizes.files}px`, "4px"] : []), "minmax(0, 1fr)");
      else if (docked) cols.push("4px", `min(${this.sizes.agent}px, 60vw)`);
    }
    $("ide").style.gridTemplateColumns = cols.join(" ");
    $("panel").classList.toggle("hidden", !this.open.panel);
    document.querySelector('[data-resize="panel"]').classList.toggle("hidden", !this.open.panel);
    if (this.sizes.panel) $("main").style.setProperty("--panel-h", this.sizes.panel + "px");
    else $("main").style.removeProperty("--panel-h");
    $("activity").innerHTML = Object.entries(this.icons).map(([which, { label, icon }]) => {
      const on = this.shown(which), badge = this.badge(which);
      return `<button class="act ${on ? "on" : ""}" data-toggle="${which}" title="${label}" aria-label="${label}" aria-pressed="${on}">${icon}${badge ? `<span class="act-badge">${badge}</span>` : ""}</button>`;
    }).join("");
  }

  makeResizer(handle) {
    const which = handle.dataset.resize;
    handle.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      handle.setPointerCapture(e.pointerId);
      handle.classList.add("drag");
      document.body.classList.add("resizing");
      const start = which === "panel" ? $("panel").getBoundingClientRect().height : $(which).getBoundingClientRect().width;
      const from = which === "panel" ? e.clientY : e.clientX;
      let collapse = false;
      const move = (ev) => {
        const delta = (which === "panel" ? ev.clientY : ev.clientX) - from;
        const want = which === "files" ? start + delta : start - delta;
        const [low, high] = which === "panel" ? [80, $("main").getBoundingClientRect().height - 120] : LIMITS[which];
        collapse = want < (which === "panel" ? 60 : 110);
        this.sizes[which] = Math.round(Math.min(high, Math.max(low, want)));
        handle.classList.toggle("collapse", collapse);
        this.apply();
      };
      const up = () => {
        handle.classList.remove("drag", "collapse");
        document.body.classList.remove("resizing");
        handle.removeEventListener("pointermove", move);
        handle.removeEventListener("pointerup", up);
        if (collapse) {
          this.sizes[which] = DEFAULTS[which];
          this.toggle(which, false);
        }
        save("studio-layout", this.sizes);
        this.apply();
      };
      handle.addEventListener("pointermove", move);
      handle.addEventListener("pointerup", up);
    });
    handle.addEventListener("dblclick", () => {
      this.sizes[which] = DEFAULTS[which];
      save("studio-layout", this.sizes);
      this.apply();
    });
  }
}
