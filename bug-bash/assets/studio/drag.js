/* Dragging tabs and files with a mouse, a pen or a finger. A mouse drag starts
 * after a few pixels. A finger has to rest on the tab first, because moving it
 * right away scrolls. */
const SLOP = 5, REST = 350;

export class Drag {
  /* pick(element) gives what can be dragged from there, {html, ...}, or null.
   * begin(item) is told when it really starts. over(x, y, item) shows where it
   * would go and returns that place, or null. drop(item, place, copy) moves it.
   * end() cleans up, whatever happened. */
  constructor({ pick, begin, over, drop, end }) {
    Object.assign(this, { pick, begin, over, drop, end });
    this.active = false;
    this.item = null;
    this.on = { move: (e) => this.move(e), up: (e) => this.up(e), stop: () => this.stop(), key: (e) => this.key(e) };
  }

  watch(el) {
    el.addEventListener("pointerdown", (e) => this.down(e));
    // Once a tab is picked up, the finger moves the tab and not the list.
    el.addEventListener("touchmove", (e) => { if (this.active) e.preventDefault(); }, { passive: false });
    el.addEventListener("contextmenu", (e) => { if (this.item && this.finger) e.preventDefault(); });
  }

  down(e) {
    if (this.item || e.button !== 0 || !e.isPrimary) return;
    const item = this.pick(e.target);
    if (!item) return;
    Object.assign(this, { item, pointer: e.pointerId, x: e.clientX, y: e.clientY, finger: e.pointerType === "touch" });
    if (this.finger) this.timer = setTimeout(() => this.start(), REST);
    this.listen("addEventListener");
  }

  listen(how) {
    window[how]("pointermove", this.on.move);
    window[how]("pointerup", this.on.up);
    window[how]("pointercancel", this.on.stop);
    window[how]("blur", this.on.stop);
    window[how]("keydown", this.on.key, true);
  }

  start() {
    this.active = true;
    this.label = document.createElement("div");
    this.label.className = "drag-label";
    this.label.innerHTML = this.item.html;
    document.body.append(this.label);
    document.body.classList.add("dragging");
    this.begin(this.item);
    // Also runs while the pointer rests, so that a long tab bar keeps scrolling.
    const step = () => {
      if (!this.active) return;
      this.place = this.over(this.x, this.y, this.item);
      this.label.classList.toggle("nowhere", !this.place);
      this.frame = requestAnimationFrame(step);
    };
    this.follow();
    step();
  }

  follow() { this.label.style.transform = `translate(${this.x + (this.finger ? -20 : 12)}px, ${this.y + (this.finger ? -52 : 10)}px)`; }

  move(e) {
    if (e.pointerId !== this.pointer) return;
    if (!this.active) {
      if (Math.hypot(e.clientX - this.x, e.clientY - this.y) < SLOP) return;
      if (this.finger) { this.stop(); return; }
      this.start();
    }
    this.x = e.clientX;
    this.y = e.clientY;
    this.follow();
  }

  up(e) {
    if (e.pointerId !== this.pointer) return;
    const { active, item } = this, place = active && this.over(e.clientX, e.clientY, item);
    this.stop();
    if (!active) return;
    // The click that follows belongs to the drag.
    const swallow = (click) => { click.stopPropagation(); click.preventDefault(); };
    window.addEventListener("click", swallow, { capture: true, once: true });
    setTimeout(() => window.removeEventListener("click", swallow, true), 0);
    if (place) this.drop(item, place, e.ctrlKey || e.altKey);
  }

  key(e) {
    if (!this.active) return;
    if (e.key === "Escape") this.stop();
    e.preventDefault();
    e.stopPropagation();
  }

  stop() {
    if (!this.item) return;
    clearTimeout(this.timer);
    this.listen("removeEventListener");
    const was = this.active;
    this.active = false;
    this.item = null;
    if (!was) return;
    cancelAnimationFrame(this.frame);
    this.label.remove();
    document.body.classList.remove("dragging");
    this.end();
  }
}
