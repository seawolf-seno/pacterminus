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
