// Exam codes: what a student types instead of their name, on the exam site.
// Eight characters shown as XXXX-XXXX, from letters and digits that are hard to mix up;
// the last one is a check, so a typo is caught before the exam starts. Codes only map
// to students in the teacher's own roster file, which never leaves their machine.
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
  // random(n) returns an integer in [0, n)
  function make(random) {
    let body = "";
    for (let i = 0; i < 7; i++) body += ALPHABET[random(ALPHABET.length)];
    const c = body + check(body);
    return c.slice(0, 4) + "-" + c.slice(4);
  }
  root.PacTerminusCodes = { normalize, make, ALPHABET };
})(typeof window !== "undefined" ? window : globalThis);
