#!/usr/bin/env node
// Grade PacTerminus exam records. Each record is the log of what a student typed;
// this replays it in a fresh game and scores the result, so scores can't be edited.
//
//   node tools/grade.mjs ~/Collected/*.json             summary table
//   node tools/grade.mjs --detail a.json                every task, answer and hint
//   node tools/grade.mjs --csv grades.csv ~/Collected/*.json
//   node tools/grade.mjs --roster roster.csv ~/Collected/*.json   exam site: codes -> names
//   node tools/grade.mjs --mastery levels.csv ~/Collected/*.json  a level per learning objective
//   node tools/grade.mjs --class ~/Classes/<class> --mastery review.csv ...
//       mastery rows named and checked against OmaMastery's class (roster.toml, plan.toml);
//       review them, then add with tools/mastery.mjs add review.csv --class ...
//   node tools/grade.mjs --removed ~/Collected/*.json   every file each student removed or replaced
//   node tools/grade.mjs --collect foundations-final --roster roster.csv ...
//       download every record handed in on the exam site (exams with "collect") into
//       ~/Collected/<exam>/ (or --into DIR), grade them with any files given, list the
//       roster's codes with no record, then offer to delete them from the site
//       (--delete: without asking; --keep: leave them). See tools/results.mjs.
// Every run also flags a record with commands entered faster than anyone types (see FAST).
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync, chmodSync } from "node:fs";
import { basename, resolve, join } from "node:path";
import { homedir } from "node:os";
import { pathToFileURL } from "node:url";
import { createInterface } from "node:readline/promises";
import { siteSettings, fetchResults, clearResults } from "./results.mjs";
import { readClass, parseCsv, csvLine, problems } from "./classes.mjs";

const args = process.argv.slice(2);
const detail = args.includes("--detail");
const removed = args.includes("--removed"); // --detail shows it too
const valueOf = (flag) => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : null; };
const csvPath = valueOf("--csv");
const rosterPath = valueOf("--roster");
const keysArg = valueOf("--keys");
const examsArg = valueOf("--exams");
const masteryPath = valueOf("--mastery");
const levelsPath = valueOf("--levels");
const collectExam = valueOf("--collect");
const intoArg = valueOf("--into");
const siteEnv = valueOf("--site-env");
const classDir = valueOf("--class");
const taken = new Set(["--csv", "--roster", "--keys", "--exams", "--mastery", "--levels", "--collect", "--into", "--site-env", "--class"].map((f) => args.indexOf(f)).filter((i) => i >= 0).map((i) => i + 1));
const files = args.filter((a, i) => !a.startsWith("--") && !taken.has(i));
if (!files.length && !collectExam) {
  console.error("usage: node tools/grade.mjs [--collect exam [--into dir] [--site-env file] [--delete|--keep]] [--detail] [--removed] [--csv out.csv] [--roster roster.csv] [--keys dir] [--exams dir] [--mastery out.csv] [--levels schedule.toml] [--class ~/Classes/<class>] [record.json ...]");
  process.exit(2);
}

// --collect: records handed in on the exam site, saved here first so the teacher keeps a copy.
let collected = [], settings = null;
if (collectExam) {
  try {
    settings = siteSettings(siteEnv);
    collected = await fetchResults(settings, collectExam);
  } catch (e) {
    console.error(`Couldn't collect ${collectExam}: ${e.message}`);
    process.exit(1);
  }
  const into = resolve(intoArg || join(homedir(), "Collected", collectExam));
  mkdirSync(into, { recursive: true, mode: 0o700 });
  for (const { record } of collected) {
    const path = join(into, `${String(record.user).replace(/[^A-Z0-9-]/g, "")}.json`);
    writeFileSync(path, JSON.stringify(record, null, 1), { mode: 0o600 });
    chmodSync(path, 0o600);
    if (!files.includes(path)) files.push(path);
  }
  console.log(`Collected ${collected.length} record${collected.length === 1 ? "" : "s"} for ${collectExam} from ${settings.site} into ${into}\n`);
}

// Answer keys are kept out of the package and the exam site. They load from --keys DIR,
// $PACTERMINUS_KEYS, or keys/ next to tools/ in a checkout; before the exams, so each
// exam picks its key up when it builds its tasks.
const keysDir = keysArg ? pathToFileURL(resolve(keysArg) + "/")
  : process.env.PACTERMINUS_KEYS ? pathToFileURL(resolve(process.env.PACTERMINUS_KEYS) + "/")
  : new URL("../keys/", import.meta.url);
if (existsSync(keysDir)) for (const f of readdirSync(keysDir).filter((f) => f.endsWith(".js"))) (0, eval)(readFileSync(new URL(f, keysDir), "utf8"));
const web = new URL("../web/", import.meta.url);
for (const f of ["engine.js", "world.js", "exam-foundations.js"]) (0, eval)(readFileSync(new URL(f, web), "utf8"));
// Exams kept in a private repo: --exams DIR loads every .js file there (its keys come from --keys).
if (examsArg) {
  const dir = pathToFileURL(resolve(examsArg) + "/");
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".js")).sort()) (0, eval)(readFileSync(new URL(f, dir), "utf8"));
}
const { grade } = globalThis.PacTerminus;
const WORLDS = globalThis.PacTerminusWorlds;
const KEYS = globalThis.PacTerminusKeys || {};

// Exam-site records carry a code, not a name. The roster (code,student) stays on the
// teacher's machine; tools/codes.mjs makes one.
const roster = new Map();
if (rosterPath) {
  for (const [code, name] of parseCsv(readFileSync(rosterPath, "utf8")).slice(1)) {
    if (code && code.trim()) roster.set(code.trim().toUpperCase(), String(name || "").trim());
  }
}
const who = (user) => (roster.size ? (roster.get(String(user).toUpperCase()) || `${user} (not in roster)`) : user);

// Mastery: an exam that lists its course's learning objectives (exam.objectives, ids as
// in OmaMastery's plan.toml) and tags each task with the objectives it shows gets a
// suggested level per objective from the percent of that objective's points earned,
// with OmaMastery's cutoffs: 100 Extending, 90 Proficient, 80 Developing, 70 Beginning,
// below that Not yet. --levels ~/Classes/schedule.toml uses that file's [score_levels]
// instead. Every level is a suggestion for the teacher to review.
const LEVELS = ["Not yet", "Beginning", "Developing", "Proficient", "Extending"];
const cutoffs = { Extending: 100, Proficient: 90, Developing: 80, Beginning: 70 };
if (levelsPath) {
  let inside = false;
  for (const line of readFileSync(levelsPath, "utf8").split(/\r?\n/)) {
    const t = line.replace(/#.*/, "").trim();
    if (t.startsWith("[")) { inside = t === "[score_levels]"; continue; }
    const m = inside && t.match(/^"?([A-Za-z ]+?)"?\s*=\s*([\d.]+)$/);
    if (m && m[1] in cutoffs) cutoffs[m[1]] = Number(m[2]);
  }
}
const levelFor = (percent) => [...LEVELS].reverse().find((l) => l === "Not yet" || percent >= cutoffs[l]);
function masteryOf(exam, r) {
  if (!exam || !exam.objectives) return null;
  const byId = Object.fromEntries(exam.tasks.map((t) => [t.id, t]));
  return exam.objectives.map((o) => {
    const tasks = r.tasks.filter((t) => (byId[t.id].objectives || []).includes(o.id));
    const points = tasks.reduce((a, t) => a + t.points, 0), earned = tasks.reduce((a, t) => a + t.earned, 0);
    const percent = points ? Math.round((earned / points) * 1000) / 10 : 0;
    const met = tasks.filter((t) => t.earned >= t.points).map((t) => t.n);
    return { id: o.id, title: o.title, level: tasks.length ? levelFor(percent) : null, percent, tasks: tasks.map((t) => t.n), met, earned, points };
  }).filter((m) => m.level);
}

// Commands entered too fast to have been typed: a different command under FAST_MS after the
// one before. People typing (and repeating a line with ↑ then Enter, which doesn't count)
// never came under 430 ms at the December 2026 finals; a tool entering commands came
// under 50 ms. FAST_FLAG or more of them puts a warning on the record. It's a reason to
// talk to the student, not proof of anything.
const FAST_MS = 250, FAST_FLAG = 3;
function tooFast(log) {
  let n = 0;
  for (let i = 1; i < (log || []).length; i++)
    if (log[i].line !== log[i - 1].line && log[i].t - log[i - 1].t < FAST_MS) n++;
  return n;
}

const rows = [];
for (const path of files) {
  let rec;
  try { rec = JSON.parse(readFileSync(path, "utf8")); } catch (e) { console.error(`${path}: not readable JSON (${e.message})`); continue; }
  if (rec.kind !== "pacterminus-exam" || !WORLDS[rec.world]) { console.error(`${path}: not a PacTerminus exam record`); continue; }
  if (!KEYS[rec.world]) {
    console.error(`No answer key for ${rec.world}. Point the grader at the keys folder: --keys DIR (it needs ${rec.world}.js).`);
    process.exit(1);
  }
  const r = grade(WORLDS[rec.world], rec);
  r.file = basename(path);
  r.code = r.user;
  r.user = who(r.user);
  r.startedAt = rec.startedAt ? new Date(rec.startedAt).toLocaleString() : "";
  const d = new Date(rec.startedAt || Date.now()); // the exam's local date, as OmaMastery writes them
  r.day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const built = WORLDS[rec.world]({ user: rec.user });
  r.mastery = masteryOf(built.exam, r);
  r.home = built.home;
  r.fast = tooFast(rec.log);
  rows.push(r);
  if (!r.versionMatches) console.error(`${path}: taken on version ${rec.worldVersion} of ${rec.world}; grading with the current version.`);
}
rows.sort((a, b) => a.user.localeCompare(b.user));

const pad = (s, n) => String(s).padEnd(n);
// Files a student removed or replaced, with when and the command, so a slip can be
// forgiven by hand. Includes what the tasks asked them to remove (spam, temp files).
const clock = (t) => new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" });
const short = (r, path) => (path.startsWith(r.home + "/") ? "~" + path.slice(r.home.length) : path);
const lostLines = (r) => r.lost.map((x) => `${clock(x.t)}  ${pad(x.how === "removed" ? "removed" : "replaced", 9)}${short(r, x.path)}${x.how === "removed" ? "" : " (" + x.how + ")"}   typed: ${x.line}`);
const printLost = (r) => {
  console.log(r.lost.length ? `   removed or replaced (${r.lost.length}):` : "   removed or replaced: nothing");
  for (const l of lostLines(r)) console.log("     " + l);
};
const status = (r) => (r.submitted ? (r.submittedHow === "time" ? "time up" : "submitted") : "NOT submitted");
console.log(pad("student", 22), pad("exam", 18), pad("score", 10), pad("min", 6), pad("hints", 6), "status");
for (const r of rows) {
  const hints = r.tasks.reduce((a, t) => a + t.hints, 0);
  console.log(pad(r.user, 22), pad(r.world, 18), pad(`${r.earned}/${r.total}`, 10), pad(r.minutesUsed, 6), pad(hints, 6), status(r));
  if (r.fast >= FAST_FLAG) console.log(`   ⚠ ${r.fast} of ${r.commands} commands came in under ${FAST_MS / 1000} s after a different one: faster than typing. Something may have entered them (an AI tool driving the browser, or a script). Talk to the student before deciding.`);
  if (removed && !detail) { printLost(r); console.log(""); }
  if (detail) {
    for (const t of r.tasks) {
      const extra = [t.answer != null ? `answer: ${t.answer}` : (t.question ? "no answer" : ""),
        t.expected && t.earned < t.points ? `expected: ${t.expected}` : "", t.hints ? `${t.hints} hint${t.hints > 1 ? "s" : ""}` : ""].filter(Boolean).join(" · ");
      console.log(`   ${String(t.n).padStart(2)}. ${pad(`${t.earned}/${t.points}`, 8)} ${t.id}${extra ? "   " + extra : ""}`);
    }
    if (r.mastery) {
      console.log("   learning objectives:");
      for (const m of r.mastery) console.log(`     ${pad(m.level, 11)} ${pad(m.percent + "%", 7)}${m.title}   tasks ${m.tasks.join(", ")}: ${m.met.length ? "met " + m.met.join(", ") : "none met"}`);
    }
    printLost(r);
    console.log(`   ${r.commands} commands typed${r.startedAt ? `, started ${r.startedAt}` : ""}${roster.size ? `, code ${r.code}` : ""}\n`);
  }
}

// How the class did on each objective: a count at each level, to plan what to reteach.
const withMastery = rows.filter((r) => r.mastery);
if (withMastery.length) {
  console.log("\nlearning objective" + " ".repeat(40) + LEVELS.map((l) => pad(l, 11)).join(""));
  for (const m of withMastery[0].mastery) {
    const counts = LEVELS.map((l) => withMastery.filter((r) => r.mastery.find((x) => x.id === m.id)?.level === l).length);
    console.log(pad(m.title, 58) + counts.map((c) => pad(c, 11)).join(""));
  }
}

// The same rows as OmaMastery's mastery.csv (date,student,objective,level,evidence), to
// review and then add to the class's file yourself. This never writes to it.
if (masteryPath) {
  const lines = ["date,student,objective,level,evidence"];
  const out = [];
  for (const r of withMastery) {
    for (const m of r.mastery) {
      const evidence = `${r.world} exam: ${m.earned} of ${m.points} points (${m.percent}%), tasks ${m.tasks.join(", ")}; met ${m.met.length ? m.met.join(", ") : "none"}`;
      out.push({ date: r.day, student: r.user, objective: m.id, level: m.level, evidence, code: r.code });
      lines.push(csvLine([r.day, r.user, m.id, m.level, evidence]));
    }
  }
  writeFileSync(masteryPath, lines.join("\n") + "\n", { mode: 0o600 });
  console.log(`\nWrote ${masteryPath}: suggested levels to review before adding them to the class's mastery.csv`);
  // --class: the same names and objective ids as OmaMastery's class, or say which don't match.
  if (classDir) {
    const klass = readClass(classDir);
    const names = new Set(klass.students), ids = new Set(klass.objectives);
    const strangers = [...new Set(out.filter((x) => !names.has(x.student)).map((x) => x.code))];
    const unknown = [...new Set(out.filter((x) => !ids.has(x.objective)).map((x) => x.objective))];
    if (strangers.length) console.log(`⚠ ${strangers.length} student${strangers.length === 1 ? "" : "s"} not named as in ${classDir}/roster.toml (codes ${strangers.join(", ")}). Fix the name in the roster CSV (or make codes with tools/codes.mjs --class) and grade again.`);
    if (unknown.length) console.log(`⚠ objectives not in ${classDir}/plan.toml: ${unknown.join(", ")}. The exam's objective ids must be the class's.`);
    if (!problems(klass, out).length) console.log(`Every row matches ${classDir}. After review: node tools/mastery.mjs add ${masteryPath} --class ${classDir}`);
  }
}

if (csvPath) {
  const ids = rows[0] ? rows[0].tasks.map((t) => t.id) : [];
  const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [["student", "code", "started", "exam", "score", "out_of", "minutes", "status", ...ids.map((i) => "task:" + i), "hints", "removed_or_replaced", "too_fast_commands"].map(q).join(",")];
  for (const r of rows) {
    lines.push([r.user, r.code, r.startedAt, r.world, r.earned, r.total, r.minutesUsed, status(r), ...r.tasks.map((t) => t.earned),
      r.tasks.reduce((a, t) => a + t.hints, 0), lostLines(r).join("; "), r.fast].map(q).join(","));
  }
  writeFileSync(csvPath, lines.join("\n") + "\n");
  console.log(`\nWrote ${csvPath}`);
}

// Who hasn't handed in (by the roster), then the records come off the site once they're safe here.
if (collectExam) {
  if (roster.size) {
    const have = new Set(rows.map((r) => String(r.code).toUpperCase()));
    const missing = [...roster].filter(([code]) => !have.has(code));
    console.log(missing.length ? `\nNo record yet from ${missing.length} in the roster:\n` + missing.map(([code, name]) => `   ${pad(name || "(no name)", 22)} ${code}`).join("\n")
      : "\nEveryone in the roster has a record.");
  }
  if (collected.length) {
    let remove = args.includes("--delete");
    if (!remove && !args.includes("--keep") && process.stdin.isTTY) {
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      remove = !/^n/i.test((await rl.question(`\nDelete these ${collected.length} records from the exam site now? Copies are in ~/Collected. [Y/n] `)).trim());
      rl.close();
    }
    if (remove) {
      // only the codes saved here, so a record that came in meanwhile waits for the next --collect
      for (const { record } of collected) await clearResults(settings, collectExam, record.user);
      console.log(`Deleted ${collected.length} record${collected.length === 1 ? "" : "s"} from the site.`);
    } else console.log(`\nThe records stay on the site (they go by themselves 30 days after the first hand-in). To delete them: node tools/results.mjs clear ${collectExam} --all`);
  }
}
