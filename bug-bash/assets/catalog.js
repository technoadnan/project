(function () {
  const { load, escapeHtml, ratingClass } = window.BugBash;
  const exercises = window.BUG_BASH_EXERCISES;
  const TIERS = [["easy", "Easy"], ["medium", "Medium"], ["hard", "Hard"]];

  function lastAttempt(slug) {
    const attempts = load("attempts:" + slug, []);
    return attempts.length ? attempts[attempts.length - 1] : null;
  }

  function isDone(slug) {
    return load("attempts:" + slug, []).some((a) => a.fixed === a.total);
  }

  function shortDate(iso) {
    return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }

  const root = document.getElementById("tiers");
  let doneTotal = 0;

  for (const [key, label] of TIERS) {
    const list = exercises.filter((e) => e.difficulty === key);
    const done = list.filter((e) => isDone(e.slug)).length;
    doneTotal += done;

    const section = document.createElement("section");
    section.className = "tier";
    section.innerHTML = `
      <div class="tier-head"><h2>${label}</h2><span>${done} of ${list.length} done</span></div>
      <ul class="exercise-list"></ul>`;
    const ul = section.querySelector("ul");

    for (const ex of list) {
      const attempt = lastAttempt(ex.slug);
      const li = document.createElement("li");
      li.className = "exercise";
      li.innerHTML = `
        <div class="title-row">
          <a class="title" href="play.html?ex=${encodeURIComponent(ex.slug)}">${escapeHtml(ex.title)}</a>
          ${isDone(ex.slug) ? '<span class="done-tick" title="All bugs fixed">✓</span>' : ""}
        </div>
        <div class="summary">${escapeHtml(ex.summary)}</div>
        <div class="meta">
          <span class="pill ${ex.difficulty}">${ex.difficulty}</span>
          <span>${ex.bugs.length} bugs</span><span>~${ex.minutes} min</span>
        </div>
        <div class="attempt">${attempt
          ? `Latest attempt<strong class="${ratingClass(attempt.rating)}">${escapeHtml(attempt.rating)}</strong>${shortDate(attempt.date)}`
          : ""}</div>`;
      ul.appendChild(li);
    }
    root.appendChild(section);
  }

  const pct = Math.round((100 * doneTotal) / exercises.length);
  document.getElementById("overall").innerHTML =
    `<div class="bar"><span style="width:${pct}%"></span></div><span>${doneTotal} of ${exercises.length} exercises done · ${exercises.reduce((n, e) => n + e.bugs.length, 0)} bugs in all</span>`;
})();
