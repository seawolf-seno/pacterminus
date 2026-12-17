// Exam site landing page: type your code, start. An exam with a prefix in site/config.json
// is picked by the code's first letter, so a student can't start the wrong one; exams
// without a prefix are picked from a list, as before.
(function () {
  "use strict";
  const site = window.PACTERMINUS_SITE || { exams: {} };
  const $ = (id) => document.getElementById(id);
  const open = Object.entries(site.exams).filter(([, e]) => e.open);
  const byList = open.filter(([, e]) => !e.prefix);
  if (!open.length) {
    $("exams").append("No exams are open right now.");
    $("go").disabled = true;
  } else if (!byList.length) {
    $("exams").hidden = true; // every open exam is picked by its code
  }
  byList.forEach(([id, e], i) => {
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
    const code = PacTerminusCodes.normalize($("code").value);
    if (!code) { $("error").textContent = "That code doesn't look right. Check each letter and number."; return; }
    const exam = PacTerminusCodes.examFor(code, site.exams) || (document.querySelector("input[name=exam]:checked") || {}).value;
    if (!exam) { $("error").textContent = "That code isn't for an exam that's open right now. Check it with your teacher."; return; }
    location.href = `play.html?world=${encodeURIComponent(exam)}&code=${encodeURIComponent(code)}`;
  });
})();
