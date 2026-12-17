// Results straight to the teacher: the rules for /api/results, the password middleware's
// teacher token, the Redis REST store, and the whole trip from hand-in to grade --collect
// on the local server (tools/serve-site.mjs), the same middleware and handler as the site.
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, existsSync, readdirSync, statSync } from "node:fs";
import { execFileSync, spawn } from "node:child_process";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url);
const { handle, KEEP_SECONDS } = await import(new URL("api/_results.js", root));
const { memory, redisRest } = await import(new URL("api/_store.js", root));
for (const f of ["engine.js", "exam-foundations.js"]) (0, eval)(readFileSync(new URL("web/" + f, root), "utf8"));
const C = globalThis.PacTerminusCodes;
let seed = 11;
const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };

// A record exactly as the exam page makes it (the same object the Save button writes).
function handIn(code, lines = ["ls", "mkdir stories"]) {
  const g = globalThis.PacTerminus.createGame(globalThis.PacTerminusWorlds["foundations-final"], { user: code, minutes: 90, askFirst: true });
  g.begin();
  for (const l of lines) g.run(l);
  g.run("submit"); g.run("submit");
  return g.record();
}

const SITE = { exams: { "foundations-final": { open: true, minutes: 90, prefix: "F", collect: true }, "advanced-final": { open: true, prefix: "A" } } };
const TOKEN = "teacher-token-for-tests";
const store = memory();
const call = async (method, { body, query = "", auth, site = SITE } = {}) => {
  const res = await handle(new Request("https://exam.example/api/results" + query, { method, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body), headers: auth ? { authorization: auth } : {} }), { store, teacherToken: TOKEN, site: async () => site });
  return { status: res.status, body: await res.json() };
};
const teacher = "Bearer " + TOKEN;

// Hand in, then the teacher gets back exactly what was sent.
const code = C.make(rnd, "F");
const rec = handIn(code);
assert.equal((await call("POST", { body: rec })).status, 201);
let got = await call("GET", { query: "?exam=foundations-final", auth: teacher });
assert.equal(got.status, 200);
assert.equal(got.body.records.length, 1);
assert.deepEqual(got.body.records[0].record, rec, "the record collected equals the results file");
assert.equal(JSON.stringify(got.body.records[0].record, null, 1), JSON.stringify(rec, null, 1));
console.log("ok a handed-in record comes back to the teacher unchanged");

// First record wins: the same one again is fine (a retry), a different one is refused.
assert.equal((await call("POST", { body: rec })).status, 200);
const other = handIn(code, ["rm inbox/spam-click-here.txt", "rm inbox/spam-click-here.txt"]);
assert.equal((await call("POST", { body: other })).status, 409);
got = await call("GET", { query: "?exam=foundations-final", auth: teacher });
assert.deepEqual(got.body.records.map((r) => r.record), [rec], "the first hand-in stays");
console.log("ok a second, different record for a code is refused");

// What the server won't take.
const bad = async (body, status, why, site) => { const r = await call("POST", { body, site }); assert.equal(r.status, status, why + ": " + JSON.stringify(r.body)); };
await bad("not json", 400, "not JSON");
await bad({ ...rec, kind: "other" }, 400, "not a record");
await bad({ ...rec, user: "Sam" }, 400, "a name instead of a code");
await bad({ ...rec, user: code.slice(0, 8) + (code[8] === "A" ? "B" : "A") }, 400, "a code with the wrong check character");
await bad({ ...rec, submittedAt: null }, 400, "not handed in");
await bad({ ...rec, log: [{ line: 3 }] }, 400, "a broken log");
await bad(handIn(C.make(rnd, "A")), 400, "an Advanced code on the Foundations exam");
await bad({ ...handIn(C.make(rnd, "F")) }, 403, "an exam that's closed", { exams: {} });
await bad({ ...handIn(C.make(rnd, "F")) }, 403, "an exam without collect", { exams: { "foundations-final": { open: true, prefix: "F" } } });
await bad(JSON.stringify({ ...handIn(C.make(rnd, "F")), pad: "x".repeat(600 * 1024) }), 413, "too large");
const cantCheck = await handle(new Request("https://exam.example/api/results", { method: "POST", body: JSON.stringify(handIn(C.make(rnd, "F"))) }), { store, teacherToken: TOKEN, site: async () => { throw new Error("down"); } });
assert.equal(cantCheck.status, 503, "if the site can't say which exams are open, nothing is stored");
const storeDown = { add: async () => { throw new Error("down"); } };
assert.equal((await handle(new Request("https://exam.example/api/results", { method: "POST", body: JSON.stringify(handIn(C.make(rnd, "F"))) }), { store: storeDown, teacherToken: TOKEN, site: async () => SITE })).status, 502);
console.log("ok records that aren't a handed-in exam with a right code for an open, collecting exam are refused");

// Reading and clearing need the teacher token, not the site password.
const basic = "Basic " + Buffer.from("student:the site password").toString("base64");
for (const auth of [undefined, basic, "Bearer wrong", "Bearer " + TOKEN + "x"]) {
  assert.equal((await call("GET", { query: "?exam=foundations-final", auth })).status, 401);
  assert.equal((await call("DELETE", { query: "?exam=foundations-final", auth })).status, 401);
}
assert.equal((await handle(new Request("https://e.x/api/results?exam=foundations-final", { headers: { authorization: teacher } }), { store, teacherToken: undefined })).status, 503, "no token set: nobody reads");
assert.equal((await call("GET", { query: "?exam=../x", auth: teacher })).status, 400);
assert.equal((await call("PUT", {})).status, 405);
// A retake: clear one code, and that student can hand in again.
assert.equal((await call("DELETE", { query: `?exam=foundations-final&code=${code.toLowerCase()}`, auth: teacher })).body.removed, 1);
assert.equal((await call("POST", { body: other })).status, 201);
const code2 = C.make(rnd, "F");
await call("POST", { body: handIn(code2) });
assert.equal((await call("DELETE", { query: "?exam=foundations-final", auth: teacher })).body.removed, 2);
assert.equal((await call("GET", { query: "?exam=foundations-final", auth: teacher })).body.records.length, 0);
console.log("ok only the teacher token reads or clears records; clearing a code allows a retake");

// The middleware lets the teacher token through to /api/ only; students still need the password.
const { default: middleware } = await import(new URL("middleware.js", root));
process.env.EXAM_PASSWORD = "tide pool: 42";
process.env.TEACHER_TOKEN = TOKEN;
const gate = (path, auth) => middleware(new Request("https://exam.example" + path, { headers: auth ? { authorization: auth } : {} })).status;
assert.equal(gate("/api/results?exam=x", teacher), 200);
assert.equal(gate("/play.html", teacher), 401, "the token isn't a way into the exam pages");
assert.equal(gate("/api/results", "Bearer nope"), 401);
assert.equal(gate("/api/results", "Basic " + Buffer.from("s:tide pool: 42").toString("base64")), 200, "students reach /api with the site password");
delete process.env.TEACHER_TOKEN;
assert.equal(gate("/api/results", teacher), 401, "no TEACHER_TOKEN set: no way in with a token");
delete process.env.EXAM_PASSWORD;
console.log("ok middleware: teacher token for /api/ only");

// The Redis REST store, against a small stand-in for the REST API (same commands and replies).
const hashes = new Map(), expiries = new Map();
let restAuth = null;
const rest = createServer(async (req, res) => {
  let body = "";
  for await (const c of req) body += c;
  restAuth = req.headers.authorization;
  const [cmd, key, field, value] = JSON.parse(body);
  const h = hashes.get(key) || new Map();
  const reply = {
    HSETNX: () => (h.has(field) ? 0 : (h.set(field, value), hashes.set(key, h), 1)),
    HGET: () => h.get(field) ?? null,
    HGETALL: () => [...h].flat(),
    HDEL: () => (h.delete(field) ? 1 : 0),
    HLEN: () => h.size,
    DEL: () => (hashes.delete(key) ? 1 : 0),
    EXPIRE: () => (expiries.set(key, Number(field)), 1),
  }[cmd];
  res.writeHead(reply ? 200 : 400, { "content-type": "application/json" });
  res.end(JSON.stringify(reply ? { result: reply() } : { error: "ERR unknown command" }));
});
await new Promise((r) => rest.listen(0, r));
const rs = redisRest(`http://localhost:${rest.address().port}`, "store-token");
assert.equal(await rs.add("foundations-final", "F222-2222", "one", KEEP_SECONDS), true);
assert.equal(restAuth, "Bearer store-token");
assert.equal(expiries.get("pacterminus:results:foundations-final"), KEEP_SECONDS);
assert.equal(await rs.add("foundations-final", "F222-2222", "two", KEEP_SECONDS), false);
assert.equal(await rs.get("foundations-final", "F222-2222"), "one");
await rs.add("foundations-final", "F333-3333", "three", KEEP_SECONDS);
assert.deepEqual(await rs.all("foundations-final"), { "F222-2222": "one", "F333-3333": "three" });
assert.deepEqual(await rs.all("advanced-final"), {});
assert.equal(await rs.remove("foundations-final", "F222-2222"), 1);
assert.equal(await rs.clear("foundations-final"), 1);
assert.deepEqual(await rs.all("foundations-final"), {});
rest.close();
console.log("ok Redis REST store");

// The whole trip on the local server: build with collect on, hand in over HTTP with the site
// password, then grade.mjs --collect saves the same record, lists who's missing, and deletes.
const xdir = mkdtempSync(join(tmpdir(), "pacterminus-results-"));
mkdirSync(join(xdir, "site"));
writeFileSync(join(xdir, "site", "config.json"), JSON.stringify({ title: "T", exams: { "foundations-final": { title: "F", open: true, minutes: 90, prefix: "F", collect: true } } }));
execFileSync("node", [new URL("tools/build-site.mjs", root).pathname], { stdio: "pipe", env: { ...process.env, PACTERMINUS_EXTRA: xdir } });
assert.match(readFileSync(new URL("dist/site-config.js", root), "utf8"), /"collect": true/);
const port = 20000 + (process.pid % 20000);
const server = spawn("node", [new URL("tools/serve-site.mjs", root).pathname, String(port)], { env: { ...process.env, EXAM_PASSWORD: "tide pool: 42", TEACHER_TOKEN: TOKEN }, stdio: ["ignore", "pipe", "inherit"] });
await new Promise((r) => server.stdout.once("data", r));
try {
  const site = `http://localhost:${port}`;
  const pw = "Basic " + Buffer.from("x:tide pool: 42").toString("base64");
  const send = (r, auth = pw) => fetch(site + "/api/results", { method: "POST", headers: { ...(auth ? { authorization: auth } : {}), "content-type": "application/json" }, body: JSON.stringify(r) });
  assert.equal((await send(rec, null)).status, 401, "no password, no hand-in");
  const page = await fetch(site + "/play.html", { headers: { authorization: pw } });
  assert.match(page.headers.get("content-security-policy"), /connect-src 'self'/, "the page may talk to its own site, and only that");
  assert.equal((await send(rec)).status, 201);
  const late = handIn(C.make(rnd, "F"));
  assert.equal((await send(late)).status, 201);

  const dir = mkdtempSync(join(tmpdir(), "pacterminus-collect-"));
  writeFileSync(join(dir, "site.env"), `EXAM_SITE=${site}/\nTEACHER_TOKEN=${TOKEN}\n`);
  const missing = C.make(rnd, "F");
  writeFileSync(join(dir, "roster.csv"), `code,student\n${code},Test Student\n${late.user},Late Student\n${missing},Absent Student\n`);
  const into = join(dir, "collected");
  const keys = process.env.PACTERMINUS_KEYS || resolve(new URL("keys/", root).pathname);
  const withKey = existsSync(join(keys, "foundations-final.js"));
  const grade = (...extra) => execFileSync("node", [new URL("tools/grade.mjs", root).pathname, "--collect", "foundations-final", "--site-env", join(dir, "site.env"), "--into", into, "--keys", keys, "--roster", join(dir, "roster.csv"), ...extra], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  if (withKey) {
    const out = grade("--keep");
    assert.match(out, /Collected 2 records for foundations-final/);
    assert.deepEqual(readdirSync(into).sort(), [`${code}.json`, `${late.user}.json`].sort());
    assert.equal(readFileSync(join(into, `${code}.json`), "utf8"), JSON.stringify(rec, null, 1), "the saved file is the results file the Save button makes");
    assert.equal(statSync(join(into, `${code}.json`)).mode & 0o777, 0o600);
    assert.match(out, /Test Student/);
    assert.match(out, /No record yet from 1 in the roster:\n\s+Absent Student\s+/);
    assert.match(out, /The records stay on the site/);
    // Grading the collected records gives the same table as grading the files.
    writeFileSync(join(dir, "a.json"), JSON.stringify(rec, null, 1));
    writeFileSync(join(dir, "b.json"), JSON.stringify(late, null, 1));
    const fromFiles = execFileSync("node", [new URL("tools/grade.mjs", root).pathname, "--keys", keys, "--roster", join(dir, "roster.csv"), join(dir, "a.json"), join(dir, "b.json")], { encoding: "utf8" });
    const table = (t) => t.split("\n").filter((l) => /Student\s+foundations-final/.test(l)).join("\n");
    assert.equal(table(out), table(fromFiles));
    assert.ok(table(out).split("\n").length === 2);
    const out2 = grade("--delete");
    assert.match(out2, /Deleted 2 records from the site/);
  } else {
    console.log("SKIP grading the collected records: no keys/foundations-final.js on this machine (set PACTERMINUS_KEYS)");
    execFileSync("node", [new URL("tools/results.mjs", root).pathname, "clear", "foundations-final", "--all", "--site-env", join(dir, "site.env")]);
  }
  const list = execFileSync("node", [new URL("tools/results.mjs", root).pathname, "list", "foundations-final", "--site-env", join(dir, "site.env")], { encoding: "utf8" });
  assert.match(list, /No records for foundations-final/);
  assert.equal((await send(rec)).status, 201, "after a clear the code can hand in again");
  console.log("ok hand-in over HTTP, then grade.mjs --collect saves, grades, lists who's missing and deletes");
} finally {
  server.kill();
}
// Put dist/ back to this repo's own site.
execFileSync("node", [new URL("tools/build-site.mjs", root).pathname], { stdio: "pipe", env: { ...process.env, PACTERMINUS_EXTRA: "" } });
