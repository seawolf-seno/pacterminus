// Exam codes: what a student types instead of their name, on the exam site.
// Eight characters shown as XXXX-XXXX, from letters and digits that are hard to mix up;
// the last one is a check, so a typo is caught before the exam starts. Codes only map
// to students in the teacher's own roster file, which never leaves their machine.
// An exam can have a prefix (one letter from the alphabet, in site/config.json): its codes
// start with that letter, so the code says which exam it's for.
(function (root) {
  "use strict";
  const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I/L
  const check = (body) => {
    let sum = 0;
    for (let i = 0; i < body.length; i++) sum += (i + 1) * (ALPHABET.indexOf(body[i]) + 1);
    return ALPHABET[sum % ALPHABET.length];
  };
  const clean = (text) => String(text || "").toUpperCase().replace(/[\s-]/g, "");
  // "abcd efgh" -> "ABCD-EFGH" if it's a valid code, else null
  function normalize(text) {
    const c = clean(text);
    if (c.length !== 8 || [...c].some((ch) => !ALPHABET.includes(ch))) return null;
    if (check(c.slice(0, 7)) !== c[7]) return null;
    return c.slice(0, 4) + "-" + c.slice(4);
  }
  // The open exam a code is for, from its first letter; null if none has that prefix.
  function examFor(code, exams) {
    const c = normalize(code);
    if (!c) return null;
    const hit = Object.entries(exams || {}).find(([, e]) => e.prefix && e.open !== false && e.prefix === c[0]);
    return hit ? hit[0] : null;
  }
  // random(n) returns an integer in [0, n); prefix (optional) is the code's first letter.
  function make(random, prefix) {
    if (prefix != null && (String(prefix).length !== 1 || !ALPHABET.includes(prefix))) throw new Error(`prefix must be one of ${ALPHABET}`);
    let body = prefix || "";
    while (body.length < 7) body += ALPHABET[random(ALPHABET.length)];
    const c = body + check(body);
    return c.slice(0, 4) + "-" + c.slice(4);
  }
  root.PacTerminusCodes = { normalize, make, examFor, ALPHABET };
})(typeof window !== "undefined" ? window : globalThis);
