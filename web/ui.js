// PacTerminus screen: draws the engine's output and handles typing.
// Which world plays comes from the desktop app (window.PACTERMINUS.world) or the
// page address (index.html?world=foundations-final&minutes=45); the quest by default.
(function () {
  "use strict";
  const host = window.PACTERMINUS || {}; // set by the desktop app: { user, native, world, minutes }
  // On the exam site (site/), site-config.js sets which exams are open and for how long;
  // the student is known only by their exam code, and the address can't change the clock.
  const site = window.PACTERMINUS_SITE || null;
  const params = new URLSearchParams(location.search);
  const worldId = host.world || params.get("world") || (site ? "" : "quest");
  const $ = (id) => document.getElementById(id);
  const log = $("log"), input = $("input"), screen = $("screen");

  function stop(message) {
    log.textContent = message;
    log.className = "err";
    input.disabled = true;
    if (site) {
      const a = document.createElement("a");
      a.href = "./";
      a.textContent = "Back to the exam list";
      log.append(document.createElement("br"), a);
    }
  }

  let siteExam = null, code = null;
  if (site) {
    siteExam = (site.exams || {})[worldId];
    code = window.PacTerminusCodes ? PacTerminusCodes.normalize(params.get("code")) : null;
    if (!siteExam || !siteExam.open) return stop("That exam isn't open. Ask your teacher.");
    if (!code) return stop("That exam code doesn't look right. Check it with your teacher.");
    if (siteExam.prefix && code[0] !== siteExam.prefix) return stop("That code is for a different exam. Go back and type your code again.");
  }
  const minutes = site ? Number(siteExam.minutes) || undefined
    : Number(host.minutes || params.get("minutes")) || undefined;

  const makeWorld = (window.PacTerminusWorlds || {})[worldId];
  if (!makeWorld) return stop(`No world called "${worldId}". Ask your teacher.`);

  // In a browser, ?user=name picks whose variant of an exam to show (for practice).
  const user = code || host.user || (params.get("user") || "").replace(/[^A-Za-z0-9._-]/g, "") || undefined;
  const SAVE_KEY = worldId === "quest" ? "pacterminus-save"
    : `pacterminus-save-${worldId}` + (host.user ? "" : "-" + (user || ""));
  let save = null;
  try { save = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { /* fresh game */ }
  const game = PacTerminus.createGame(makeWorld, { user, save, minutes });
  const info = game.world();
  const native = (msg) => { try { window.webkit.messageHandlers.omaterminus.postMessage(msg); return true; } catch (e) { return false; } };

  if (info.exam) {
    document.body.classList.add("exam");
    document.title = `${info.examTitle} · PacTerminus`;
    $("brand").textContent = "PacTerminus Exam";
  }

  function persist() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(game.save())); } catch (e) { /* not saved */ }
    // The desktop app writes the exam record to a file after every command.
    if (info.exam) native(JSON.stringify({ type: "exam", record: game.record() }));
  }

  function picture(path) {
    if (!window.PacTerminusArt) return;
    const c = document.createElement("canvas");
    c.width = PacTerminusArt.W;
    c.height = PacTerminusArt.H;
    c.className = "pic";
    c.setAttribute("role", "img");
    c.setAttribute("aria-label", "Picture of " + (path.split("/").pop() || "the town"));
    const has = (name) => game.exists(path.replace(/\/$/, "") + "/" + name);
    if (PacTerminusArt.draw(c.getContext("2d"), worldId, path, has)) log.appendChild(c);
  }

  function line(entry) {
    if (entry.clear) { log.textContent = ""; return; }
    if (entry.room) { picture(entry.room); return; }
    if (entry.complete) { celebrate(); return; }
    if (entry.submitted) { handedIn(); return; }
    const div = document.createElement("div");
    if (entry.cls) div.className = entry.cls;
    if (entry.mark) highlight(div, entry.text, entry.mark, entry.ci);
    else div.textContent = entry.text;
    log.appendChild(div);
  }

  function highlight(div, text, word, ci) {
    const hay = ci ? text.toLowerCase() : text;
    const needle = ci ? word.toLowerCase() : word;
    let i = 0, j;
    while ((j = hay.indexOf(needle, i)) >= 0) {
      div.append(text.slice(i, j));
      const m = document.createElement("mark");
      m.textContent = text.slice(j, j + word.length);
      div.append(m);
      i = j + word.length;
    }
    div.append(text.slice(i));
  }

  function echo(text) {
    const div = document.createElement("div");
    div.className = "cmd";
    const p = document.createElement("span");
    p.className = "p";
    p.textContent = game.prompt() + " ";
    div.append(p, text);
    log.appendChild(div);
  }

  const clock = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

  function refresh() {
    $("prompt").textContent = game.prompt();
    if (info.exam) {
      $("chapter").textContent = info.examTitle + (code ? " · " + code : "") + (game.isSubmitted() ? " · handed in" : "");
      $("goal").textContent = game.isSubmitted() ? "" : game.goal();
      tick();
    } else {
      $("goal").textContent = game.isComplete() ? "" : "Goal: " + game.goal();
      $("chapter").textContent = game.isComplete() ? "Quest complete" : game.chapter();
      const p = game.progress();
      $("progress-fill").style.width = Math.min(100, (100 * p.step) / p.total) + "%";
    }
    screen.scrollTop = screen.scrollHeight;
  }

  // Exam clock: time used, or time left when there's a limit (the bar fills as it runs out).
  function tick() {
    const left = game.timeLeft();
    $("clock").textContent = info.minutes ? `${clock(left)} left` : `${clock(game.elapsed())}`;
    $("clock").classList.toggle("low", info.minutes && left < 5 * 60000);
    $("progress").hidden = !info.minutes;
    if (info.minutes) $("progress-fill").style.width = Math.min(100, 100 * (1 - left / (info.minutes * 60000))) + "%";
  }
  if (info.exam && !game.isSubmitted()) {
    const timer = setInterval(() => {
      if (game.isSubmitted()) { clearInterval(timer); return; }
      const out = game.expire();
      if (out.length) { out.forEach(line); persist(); refresh(); } else tick();
    }, 1000);
  }

  function celebrate() {
    // The desktop app writes the unlock marker and reloads the desktop.
    native("complete");
    if (!host.native) $("apps").hidden = true;
    $("done").hidden = false;
    $("stay").focus();
  }

  function handedIn() {
    input.disabled = true;
    $("done-title").textContent = "Exam handed in";
    $("done-text").textContent = host.native
      ? "Your work is saved. Raise your hand to tell your teacher you're done."
      : site ? `Save your results file (${worldId}-${user}.json) and upload it to Canvas. Then raise your hand.`
      : "Save your results file and turn it in the way your teacher asked.";
    $("apps").hidden = true;
    $("stay").hidden = true;
    $("save-results").hidden = !!host.native;
    $("done").hidden = false;
    if (!host.native) $("save-results").focus();
    if (collect) sendResults();
  }

  // Exams with "collect" send the record to the site when handed in, so the teacher has it
  // without a Canvas upload (api/results.js). If it can't get through, the page keeps trying
  // while it's open (and again when it's reopened), and the Save button is the backup.
  const collect = !!(site && siteExam.collect && !host.native);
  const SENT_KEY = SAVE_KEY + "-sent";
  let retry = null, sending = false;
  const sent = () => { try { return localStorage.getItem(SENT_KEY) === "yes"; } catch (e) { return false; } };
  function sayResults(text, saveLabel) {
    $("done-text").textContent = text;
    $("save-results").textContent = saveLabel;
  }
  async function sendResults() {
    clearTimeout(retry);
    if (sent()) return sayResults("Your teacher has your results. Raise your hand to tell them you're done.", "Save a copy (optional)");
    if (sending) return;
    sending = true;
    sayResults("Sending your results to your teacher…", "Save results file");
    let res = null;
    try {
      res = await fetch("/api/results", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(game.record()), cache: "no-store" });
    } catch (e) { /* no connection */ }
    sending = false;
    if (res && res.ok) {
      try { localStorage.setItem(SENT_KEY, "yes"); } catch (e) { /* shown below anyway */ }
      return sayResults("Your teacher has your results. Raise your hand to tell them you're done.", "Save a copy (optional)");
    }
    const why = res ? ((await res.json().catch(() => ({}))).error || `error ${res.status}`) : "";
    if (res && res.status >= 400 && res.status < 500 && ![408, 429].includes(res.status)) {
      return sayResults(`Your results couldn't be sent: ${why} Save your results file (${worldId}-${user}.json), upload it to Canvas and tell your teacher.`, "Save results file");
    }
    sayResults(`Your results haven't reached your teacher yet${res ? "" : " (no connection)"}. Keep this page open: it keeps trying. Or save your results file and upload it to Canvas.`, "Save results file");
    retry = setTimeout(sendResults, 15000);
  }
  if (collect) addEventListener("online", () => { if (game.isSubmitted()) sendResults(); });
  $("stay").addEventListener("click", () => { $("done").hidden = true; input.focus(); });
  $("save-results").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(game.record(), null, 1)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${worldId}-${game.record().user}.json`;
    a.click();
  });

  // Already finished on an earlier run? Re-send, in case the unlock didn't land.
  if (!info.exam && game.isComplete()) native("complete");

  let history = game.history(), cursor = history.length;

  $("line").addEventListener("submit", (e) => {
    e.preventDefault();
    const text = input.value;
    input.value = "";
    echo(text);
    game.run(text).forEach(line);
    history = game.history();
    cursor = history.length;
    persist();
    refresh();
  });

  input.addEventListener("keydown", (e) => {
    if (e.key === "Tab") {
      e.preventDefault();
      const r = game.complete(input.value);
      input.value = r.line;
      if (r.options.length) {
        echo(input.value);
        line({ text: r.options.join("   "), cls: "dim" });
        refresh();
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (cursor > 0) input.value = history[--cursor];
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      cursor = Math.min(history.length, cursor + 1);
      input.value = history[cursor] || "";
    } else if (e.key === "l" && e.ctrlKey) {
      e.preventDefault();
      log.textContent = "";
    }
  });

  // Clicking anywhere puts you back at the prompt (but leave text selection alone).
  screen.addEventListener("click", () => { if (!window.getSelection().toString()) input.focus(); });

  game.begin().forEach(line);
  persist();
  refresh();
  if (info.exam && game.isSubmitted()) handedIn();
  else input.focus();
})();
