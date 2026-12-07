#!/usr/bin/env node
// Grade PacTerminus exam records. Each record is the log of what a student typed;
// this replays it in a fresh game and scores the result, so scores can't be edited.
//
//   node tools/grade.mjs ~/Collected/*.json             summary table
//   node tools/grade.mjs --detail a.json                every task, answer and hint
//   node tools/grade.mjs --csv grades.csv ~/Collected/*.json
//   node tools/grade.mjs --roster roster.csv ~/Collected/*.json   exam site: codes -> names
//   node tools/grade.mjs --mastery levels.csv ~/Collected/*.json  a level per learning objective
import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { basename, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const args = process.argv.slice(2);
const detail = args.includes("--detail");
const valueOf = (flag) => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : null; };
const csvPath = valueOf("--csv");
const rosterPath = valueOf("--roster");
const keysArg = valueOf("--keys");
const examsArg = valueOf("--exams");
const masteryPath = valueOf("--mastery");
const levelsPath = valueOf("--levels");
const taken = new Set(["--csv", "--roster", "--keys", "--exams", "--mastery", "--levels"].map((f) => args.indexOf(f)).filter((i) => i >= 0).map((i) => i + 1));
const files = args.filter((a, i) => !a.startsWith("--") && !taken.has(i));
if (!files.length) {
  console.error("usage: node tools/grade.mjs [--detail] [--csv out.csv] [--roster roster.csv] [--keys dir] [--exams dir] [--mastery out.csv] [--levels schedule.toml] record.json ...");
  process.exit(2);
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
  for (const line of readFileSync(rosterPath, "utf8").split(/\r?\n/).slice(1)) {
    const [code, ...name] = line.split(",");
    if (code && code.trim()) roster.set(code.trim().toUpperCase(), name.join(",").trim().replace(/^"|"$/g, ""));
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
  r.day = new Date(rec.startedAt || Date.now()).toISOString().slice(0, 10);
  r.mastery = masteryOf(WORLDS[rec.world]({ user: rec.user }).exam, r);
  rows.push(r);
  if (!r.versionMatches) console.error(`${path}: taken on version ${rec.worldVersion} of ${rec.world}; grading with the current version.`);
}
rows.sort((a, b) => a.user.localeCompare(b.user));

const pad = (s, n) => String(s).padEnd(n);
const status = (r) => (r.submitted ? (r.submittedHow === "time" ? "time up" : "submitted") : "NOT submitted");
console.log(pad("student", 22), pad("exam", 18), pad("score", 10), pad("min", 6), pad("hints", 6), "status");
for (const r of rows) {
  const hints = r.tasks.reduce((a, t) => a + t.hints, 0);
  console.log(pad(r.user, 22), pad(r.world, 18), pad(`${r.earned}/${r.total}`, 10), pad(r.minutesUsed, 6), pad(hints, 6), status(r));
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
  const q = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  const lines = ["date,student,objective,level,evidence"];
  for (const r of withMastery) {
    for (const m of r.mastery) {
      const evidence = `${r.world} exam: ${m.earned} of ${m.points} points (${m.percent}%), tasks ${m.tasks.join(", ")}; met ${m.met.length ? m.met.join(", ") : "none"}`;
      lines.push([r.day, r.user, m.id, m.level, evidence].map(q).join(","));
    }
  }
  writeFileSync(masteryPath, lines.join("\n") + "\n");
  console.log(`\nWrote ${masteryPath}: suggested levels to review before adding them to the class's mastery.csv`);
}

if (csvPath) {
  const ids = rows[0] ? rows[0].tasks.map((t) => t.id) : [];
  const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [["student", "code", "started", "exam", "score", "out_of", "minutes", "status", ...ids.map((i) => "task:" + i), "hints"].map(q).join(",")];
  for (const r of rows) {
    lines.push([r.user, r.code, r.startedAt, r.world, r.earned, r.total, r.minutesUsed, status(r), ...r.tasks.map((t) => t.earned),
      r.tasks.reduce((a, t) => a + t.hints, 0)].map(q).join(","));
  }
  writeFileSync(csvPath, lines.join("\n") + "\n");
  console.log(`\nWrote ${csvPath}`);
}
