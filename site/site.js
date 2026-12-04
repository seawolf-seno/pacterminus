// Exam site landing page: pick an open exam, type your code, start.
(function () {
  "use strict";
  const site = window.PACTERMINUS_SITE || { exams: {} };
  const $ = (id) => document.getElementById(id);
  const open = Object.entries(site.exams).filter(([, e]) => e.open);
  if (!open.length) {
    $("exams").append("No exams are open right now.");
    $("go").disabled = true;
  }
  open.forEach(([id, e], i) => {
    const label = document.createElement("label");
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = "exam";
    radio.value = id;
    radio.checked = i === 0;
    label.append(radio, ` ${e.title}` + (e.minutes ? ` (${e.minutes} minutes)` : ""));
    $("exams").append(label);
  });
  $("start").addEventListener("submit", (ev) => {
    ev.preventDefault();
    const exam = (document.querySelector("input[name=exam]:checked") || {}).value;
    const code = PacTerminusCodes.normalize($("code").value);
    if (!exam) return;
    if (!code) { $("error").textContent = "That code doesn't look right. Check each letter and number."; return; }
    location.href = `play.html?world=${encodeURIComponent(exam)}&code=${encodeURIComponent(code)}`;
  });
})();
