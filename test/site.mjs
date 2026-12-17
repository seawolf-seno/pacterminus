// Exam site: codes, the password gate, the build (no answers in it), and roster grading.
import { readFileSync, writeFileSync, mkdtempSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url);
(0, eval)(readFileSync(new URL("web/codes.js", root), "utf8"));
const C = globalThis.PacTerminusCodes;

// Codes: every made code is valid, in any case or spacing; one wrong character is caught.
let seed = 7;
const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
let caught = 0, typos = 0;
for (let i = 0; i < 500; i++) {
  const c = C.make(rnd);
  assert.match(c, /^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  assert.equal(C.normalize(c), c);
  assert.equal(C.normalize(c.toLowerCase().replace("-", " ")), c);
  const flat = c.replace("-", ""), at = rnd(8);
  for (const ch of C.ALPHABET) {
    if (ch === flat[at]) continue;
    typos++;
    if (!C.normalize(flat.slice(0, at) + ch + flat.slice(at + 1))) caught++;
  }
}
assert.equal(caught, typos, "every one-character typo is caught");
assert.equal(C.normalize("ABCD-EFG0"), null);
assert.equal(C.normalize(""), null);
console.log(`ok codes (${typos} one-character typos, all caught)`);

// Codes for one exam: they start with its prefix, still catch every typo, and pick the exam.
let ptypos = 0, pcaught = 0;
for (let i = 0; i < 300; i++) {
  const c = C.make(rnd, "A");
  assert.equal(c[0], "A");
  assert.equal(C.normalize(c), c);
  const flat = c.replace("-", ""), at = rnd(8);
  for (const ch of C.ALPHABET) {
    if (ch === flat[at]) continue;
    ptypos++;
    if (!C.normalize(flat.slice(0, at) + ch + flat.slice(at + 1))) pcaught++;
  }
}
assert.equal(pcaught, ptypos, "a typo in a prefixed code, the prefix included, is caught");
const examsOpen = { "advanced-final": { open: true, prefix: "A" }, "foundations-final": { open: true, prefix: "F" }, old: { open: true } };
assert.equal(C.examFor(C.make(rnd, "A"), examsOpen), "advanced-final");
assert.equal(C.examFor(C.make(rnd, "F").toLowerCase(), examsOpen), "foundations-final");
assert.equal(C.examFor(C.make(rnd, "Q"), examsOpen), null, "no open exam has that letter");
assert.equal(C.examFor(C.make(rnd, "A"), { "advanced-final": { open: false, prefix: "A" } }), null, "closed exams aren't picked");
assert.equal(C.examFor("not a code", examsOpen), null);
assert.throws(() => C.make(rnd, "0"), /prefix/);
assert.throws(() => C.make(rnd, "AB"), /prefix/);

// tools/codes.mjs --exam reads the prefix from a site config.
const cdir = mkdtempSync(join(tmpdir(), "pacterminus-codes-"));
writeFileSync(join(cdir, "config.json"), JSON.stringify({ exams: { "advanced-final": { prefix: "A" }, plain: {} } }));
const made = execFileSync("node", [new URL("tools/codes.mjs", root).pathname, "5", "--exam", "advanced-final", "--config", join(cdir, "config.json")], { encoding: "utf8" }).trim().split("\n");
assert.equal(made[0], "code,student");
assert.equal(made.length, 6);
for (const l of made.slice(1)) { assert.match(l, /^A[A-Z2-9]{3}-[A-Z2-9]{4},$/); assert.ok(C.normalize(l.slice(0, 9))); }
assert.throws(() => execFileSync("node", [new URL("tools/codes.mjs", root).pathname, "5", "--exam", "plain", "--config", join(cdir, "config.json")], { stdio: "pipe" }), /no "prefix"/);
console.log("ok codes for one exam (prefix picks the exam; typos still caught)");

// The build gives the page each open exam's prefix, and refuses a bad or shared one.
const xdir = mkdtempSync(join(tmpdir(), "pacterminus-extra-"));
const buildWith = (exams) => {
  execFileSync("mkdir", ["-p", join(xdir, "site")]);
  writeFileSync(join(xdir, "site", "config.json"), JSON.stringify({ title: "T", exams }));
  return execFileSync("node", [new URL("tools/build-site.mjs", root).pathname], { stdio: "pipe", env: { ...process.env, PACTERMINUS_EXTRA: xdir } });
};
buildWith({ "foundations-final": { title: "F", open: true, minutes: 90, prefix: "F" } });
assert.match(readFileSync(new URL("dist/site-config.js", root), "utf8"), /"prefix": "F"/);
assert.throws(() => buildWith({ "foundations-final": { title: "F", open: true, prefix: "F" }, other: { title: "O", open: false, prefix: "F" } }), /share the prefix F/);
assert.throws(() => buildWith({ "foundations-final": { title: "F", open: true, prefix: "0" } }), /prefix must be one letter/);
console.log("ok site build passes prefixes and refuses bad ones");

// Password gate.
const { default: middleware, passwordFrom } = await import(new URL("middleware.js", root));
const req = (auth) => new Request("https://exam.example/play.html", { headers: auth ? { authorization: auth } : {} });
const basic = (user, pw) => "Basic " + Buffer.from(`${user}:${pw}`).toString("base64");
delete process.env.EXAM_PASSWORD;
assert.equal(middleware(req(basic("x", "anything"))).status, 503, "closed when no password is set");
process.env.EXAM_PASSWORD = "tide pool: 42";
let r = middleware(req());
assert.equal(r.status, 401);
assert.match(r.headers.get("www-authenticate"), /^Basic realm=/);
assert.equal(middleware(req(basic("student", "tide pool"))).status, 401);
assert.equal(middleware(req("Bearer tide pool: 42")).status, 401);
assert.equal(middleware(req("Basic !!!")).status, 401);
r = middleware(req(basic("anyone", "tide pool: 42")));
assert.equal(r.status, 200);
assert.equal(r.headers.get("x-middleware-next"), "1");
assert.equal(passwordFrom(basic("a", "b:c")), "b:c", "a colon in the password is kept");
delete process.env.EXAM_PASSWORD;
console.log("ok password gate");

// Build: dist/ has the exam but not the quest or the key (build-site.mjs checks the key too).
execFileSync("node", [new URL("tools/build-site.mjs", root).pathname], { stdio: "pipe" });
const dist = (f) => readFileSync(new URL("dist/" + f, root), "utf8");
assert.ok(!dist("play.html").includes("world.js"));
assert.ok(dist("site-config.js").includes("foundations-final"));
assert.throws(() => dist("world.js"));
console.log("ok site build has no quest and no answers");

// A browser record from the site (user = code) grades with the roster's name.
if (!existsSync(new URL("keys/foundations-final.js", root))) { console.log("SKIP roster grading: no keys/ on this machine"); process.exit(0); }
(0, eval)(readFileSync(new URL("keys/foundations-final.js", root), "utf8"));
for (const f of ["engine.js", "exam-foundations.js"]) (0, eval)(readFileSync(new URL("web/" + f, root), "utf8"));
const code = C.make(rnd);
const g = globalThis.PacTerminus.createGame(globalThis.PacTerminusWorlds["foundations-final"], { user: code, minutes: 90 });
g.begin();
g.run("mkdir stories");
g.run("submit"); g.run("submit");
const dir = mkdtempSync(join(tmpdir(), "pacterminus-site-"));
writeFileSync(join(dir, "rec.json"), JSON.stringify(g.record()));
writeFileSync(join(dir, "roster.csv"), `code,student\n${code},Test Student\n`);
const out = execFileSync("node", [new URL("tools/grade.mjs", root).pathname, "--roster", join(dir, "roster.csv"), "--detail", join(dir, "rec.json")], { encoding: "utf8" });
assert.match(out, /Test Student/);
assert.match(out, new RegExp("code " + code));
const out2 = execFileSync("node", [new URL("tools/grade.mjs", root).pathname, "--roster", join(dir, "roster.csv"), join(dir, "rec.json"), "--csv", join(dir, "g.csv")], { encoding: "utf8" });
assert.match(readFileSync(join(dir, "g.csv"), "utf8"), new RegExp(`"Test Student","${code}"`));
assert.ok(out2.includes("submitted"));
console.log("ok roster grading");

// The grader flags commands entered faster than anyone types; a repeated line (↑ then Enter) doesn't count.
const timedRun = (user, steps) => {
  let t = 1_000_000;
  const tg = globalThis.PacTerminus.createGame(globalThis.PacTerminusWorlds["foundations-final"], { user, now: () => t });
  tg.begin();
  for (const [ms, l] of steps) { t += ms; tg.run(l); }
  return tg.record();
};
const human = timedRun(code, [[3000, "ls"], [900, "cat README.txt"], [500, "rm inbox/spam-click-here.txt"], [150, "rm inbox/spam-click-here.txt"], [180, "rm inbox/spam-click-here.txt"], [4000, "tasks"]]);
const tool = timedRun(code, [[3000, "ls"], [12, "cat README.txt"], [9, "pwd"], [10, "tasks"], [2000, "ls inbox"]]);
writeFileSync(join(dir, "human.json"), JSON.stringify(human));
writeFileSync(join(dir, "tool.json"), JSON.stringify(tool));
const flagged = (f) => execFileSync("node", [new URL("tools/grade.mjs", root).pathname, join(dir, f), "--csv", join(dir, "f.csv")], { encoding: "utf8" });
assert.doesNotMatch(flagged("human.json"), /faster than typing/, "repeating a line quickly isn't flagged");
assert.match(readFileSync(join(dir, "f.csv"), "utf8"), /,"0"\n?$/m);
assert.match(flagged("tool.json"), /⚠ 3 of 5 commands came in under 0.25 s after a different one: faster than typing/);
assert.match(readFileSync(join(dir, "f.csv"), "utf8"), /,"3"\n?$/m);
console.log("ok grader flags commands entered faster than typing");
