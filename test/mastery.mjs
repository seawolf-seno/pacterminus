// Exam mastery levels into OmaMastery's class files: codes named from roster.toml, the
// grader's rows checked against the class, and tools/mastery.mjs adding reviewed rows to
// mastery.csv the way OmaMastery writes it. A fictional class in a temp folder only.
import { readFileSync, writeFileSync, mkdtempSync, statSync, existsSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url);
const tool = (f) => new URL("tools/" + f, root).pathname;
const { csvField, parseCsv, readClass, appendMastery, problems } = await import(tool("classes.mjs"));

// The same quoting as OmaMastery's Classbook::csvField.
assert.equal(csvField("plain words"), "plain words");
assert.equal(csvField("Rivera, Zz"), '"Rivera, Zz"');
assert.equal(csvField('say "hi"'), '"say ""hi"""');
assert.equal(csvField("two\nlines"), "two lines");
assert.deepEqual(parseCsv('a,"b, c","d ""e"""\n1,2,3\n'), [["a", "b, c", 'd "e"'], ["1", "2", "3"]]);
console.log("ok CSV like OmaMastery's");

// A fictional class folder as OmaMastery makes it.
const klass = mkdtempSync(join(tmpdir(), "pacterminus-class-"));
writeFileSync(join(klass, "roster.toml"), `# PRIVATE (fictional here)\n\n[[student]]\nname = "Zz Ava"\ncanvas_id = "101"\n\n[[student]]\nname = "Zz Rivera, B."\ncanvas_id = "102"\n\n[[student]]\nname = "Zz \\"Cy\\" Lee"\n`);
writeFileSync(join(klass, "plan.toml"), `[[objective]]\nid = "terminal-fundamentals"\ntitle = "Terminal Fundamentals"\nidea = "x"\nweek = "2026-09-14"\n\n[[objective]]\nid = "organize-your-digital-life"\ntitle = "Organize Your Digital Life"\n`);
const c = readClass(klass);
assert.deepEqual(c.students, ["Zz Ava", "Zz Rivera, B.", 'Zz "Cy" Lee']);
assert.deepEqual(c.objectives, ["terminal-fundamentals", "organize-your-digital-life"]);

// codes.mjs --class: one code per student, named exactly as in roster.toml.
const cfg = join(klass, "config.json");
writeFileSync(cfg, JSON.stringify({ exams: { "foundations-final": { prefix: "F" } } }));
const roster = execFileSync("node", [tool("codes.mjs"), "--exam", "foundations-final", "--config", cfg, "--class", klass], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const rrows = parseCsv(roster);
assert.deepEqual(rrows[0], ["code", "student"]);
assert.deepEqual(rrows.slice(1).map((r) => r[1]), c.students);
for (const [code] of rrows.slice(1)) assert.match(code, /^F[A-Z2-9]{3}-[A-Z2-9]{4}$/);
console.log("ok codes --class names each code as roster.toml does");

// Adding reviewed rows: checked first, then appended like OmaMastery (header, owner-only, no repeats).
const rows = [
  { date: "2026-12-17", student: "Zz Ava", objective: "terminal-fundamentals", level: "Proficient", evidence: "foundations-final exam: 27 of 30 points (90%), tasks 1, 7; met 1" },
  { date: "2026-12-17", student: "Zz Rivera, B.", objective: "organize-your-digital-life", level: "Not yet", evidence: "e" },
];
assert.deepEqual(problems(c, rows), []);
assert.equal(problems(c, [{ ...rows[0], student: "Ava" }]).length, 1, "a name that isn't roster.toml's");
assert.equal(problems(c, [{ ...rows[0], objective: "nope" }]).length, 1);
assert.equal(problems(c, [{ ...rows[0], level: "Mastered" }]).length, 1);
assert.equal(problems(c, [{ ...rows[0], date: "12/17/2026" }]).length, 1);
assert.deepEqual(appendMastery(c, rows), { added: 2, skipped: 0 });
assert.equal(statSync(c.mastery).mode & 0o777, 0o600);
let text = readFileSync(c.mastery, "utf8");
assert.equal(text, "date,student,objective,level,evidence\n2026-12-17,Zz Ava,terminal-fundamentals,Proficient,\"foundations-final exam: 27 of 30 points (90%), tasks 1, 7; met 1\"\n2026-12-17,\"Zz Rivera, B.\",organize-your-digital-life,Not yet,e\n");
assert.deepEqual(appendMastery(c, rows), { added: 0, skipped: 2 }, "running it again adds nothing");
// A log OmaMastery already wrote (no newline at the end, group-filled rows) is kept as it was.
writeFileSync(c.mastery, "date,student,objective,level,evidence\n2026-10-01,Zz Ava,terminal-fundamentals,Developing,quiz", { mode: 0o600 });
appendMastery(c, rows.slice(0, 1));
text = readFileSync(c.mastery, "utf8");
assert.ok(text.startsWith("date,student,objective,level,evidence\n2026-10-01,Zz Ava,terminal-fundamentals,Developing,quiz\n2026-12-17,Zz Ava,"));
console.log("ok rows added to mastery.csv as OmaMastery writes them, once");

// tools/mastery.mjs: a review file with any wrong row adds nothing and names no student.
const review = join(klass, "review.csv");
writeFileSync(review, "date,student,objective,level,evidence\n2026-12-17,Zz Ava,organize-your-digital-life,Extending,x\n2026-12-17,Zz Somebody Else,organize-your-digital-life,Extending,x\n");
const before = readFileSync(c.mastery, "utf8");
const bad = spawnSync("node", [tool("mastery.mjs"), "add", review, "--class", klass], { encoding: "utf8" });
assert.equal(bad.status, 1);
assert.match(bad.stderr, /row 2: a student who isn't in the class's roster.toml/);
assert.doesNotMatch(bad.stderr, /Somebody/);
assert.equal(readFileSync(c.mastery, "utf8"), before, "nothing added");
writeFileSync(review, "date,student,objective,level,evidence\n2026-12-17,Zz Ava,organize-your-digital-life,Extending,x\n");
assert.match(execFileSync("node", [tool("mastery.mjs"), "add", review, "--class", klass, "--dry-run"], { encoding: "utf8" }), /1 rows check out.*Nothing added/);
assert.equal(readFileSync(c.mastery, "utf8"), before);
assert.match(execFileSync("node", [tool("mastery.mjs"), "add", review, "--class", klass], { encoding: "utf8" }), /Added 1 level/);
console.log("ok tools/mastery.mjs checks every row before adding any");

// The grader with --class: rows named and dated as OmaMastery's, a mismatch pointed out by code.
const keys = process.env.PACTERMINUS_KEYS || resolve(new URL("keys/", root).pathname);
if (!existsSync(join(keys, "foundations-final.js"))) {
  console.log("SKIP grading with --class: no keys/foundations-final.js on this machine (set PACTERMINUS_KEYS)");
  process.exit(0);
}
for (const f of ["engine.js", "exam-foundations.js"]) (0, eval)(readFileSync(new URL("web/" + f, root), "utf8"));
const [, [codeA], [codeB], [codeC]] = rrows;
// An evening exam in California: 7 pm on Dec 17 is already Dec 18 in UTC.
const started = Date.parse("2026-12-18T03:00:00Z");
const recFor = (code) => {
  let t = started;
  const g = globalThis.PacTerminus.createGame(globalThis.PacTerminusWorlds["foundations-final"], { user: code, minutes: 90, now: () => (t += 4000) });
  g.begin(); g.run("cd ~"); g.run("pwd"); g.run("submit"); g.run("submit");
  return g.record();
};
for (const code of [codeA, codeB]) writeFileSync(join(klass, code + ".json"), JSON.stringify(recFor(code)));
writeFileSync(join(klass, "roster.csv"), roster);
const grade = (rosterFile) => execFileSync("node", [tool("grade.mjs"), "--keys", keys, "--roster", rosterFile, "--class", klass, "--mastery", join(klass, "levels.csv"), join(klass, codeA + ".json"), join(klass, codeB + ".json")], { encoding: "utf8", env: { ...process.env, TZ: "America/Los_Angeles" } });
let out = grade(join(klass, "roster.csv"));
assert.match(out, /Every row matches/);
const levels = parseCsv(readFileSync(join(klass, "levels.csv"), "utf8"));
assert.deepEqual([...new Set(levels.slice(1).map((r) => r[1]))].sort(), ["Zz Ava", "Zz Rivera, B."]);
assert.ok(levels.slice(1).every((r) => r[0] === "2026-12-17"), "the exam's local date, not UTC's");
assert.equal(statSync(join(klass, "levels.csv")).mode & 0o777, 0o600);
assert.match(execFileSync("node", [tool("mastery.mjs"), "add", join(klass, "levels.csv"), "--class", klass], { encoding: "utf8" }), /Added 4 levels/);
// A hand-made roster with a different spelling is caught, by code.
writeFileSync(join(klass, "roster2.csv"), `code,student\n${codeA},Ava Zz\n${codeB},"Zz Rivera, B."\n`);
out = grade(join(klass, "roster2.csv"));
assert.match(out, new RegExp(`⚠ 1 student not named as in .*roster.toml \\(codes ${codeA}\\)`));
assert.doesNotMatch(out, /Every row matches/);
assert.ok(codeC);
console.log("ok grader --class: rows named and dated as OmaMastery's; a mismatch is pointed out");
