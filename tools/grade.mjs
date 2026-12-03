#!/usr/bin/env node
// Grade PacTerminus exam records. Each record is the log of what a student typed;
// this replays it in a fresh game and scores the result, so scores can't be edited.
//
//   node tools/grade.mjs ~/Collected/*.json             summary table
//   node tools/grade.mjs --detail a.json                every task, answer and hint
//   node tools/grade.mjs --csv grades.csv ~/Collected/*.json
import { readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";

const web = new URL("../web/", import.meta.url);
for (const f of ["engine.js", "world.js", "exam-foundations.js"]) (0, eval)(readFileSync(new URL(f, web), "utf8"));
const { grade } = globalThis.PacTerminus;
const WORLDS = globalThis.PacTerminusWorlds;

const args = process.argv.slice(2);
const detail = args.includes("--detail");
const csvAt = args.indexOf("--csv");
const csvPath = csvAt >= 0 ? args[csvAt + 1] : null;
const files = args.filter((a, i) => !a.startsWith("--") && !(csvAt >= 0 && i === csvAt + 1));
if (!files.length) {
  console.error("usage: node tools/grade.mjs [--detail] [--csv out.csv] record.json ...");
  process.exit(2);
}

const rows = [];
for (const path of files) {
  let rec;
  try { rec = JSON.parse(readFileSync(path, "utf8")); } catch (e) { console.error(`${path}: not readable JSON (${e.message})`); continue; }
  if (rec.kind !== "pacterminus-exam" || !WORLDS[rec.world]) { console.error(`${path}: not a PacTerminus exam record`); continue; }
  const r = grade(WORLDS[rec.world], rec);
  r.file = basename(path);
  rows.push(r);
  if (!r.versionMatches) console.error(`${path}: taken on version ${rec.worldVersion} of ${rec.world}; grading with the current version.`);
}
rows.sort((a, b) => a.user.localeCompare(b.user));

const pad = (s, n) => String(s).padEnd(n);
const status = (r) => (r.submitted ? (r.submittedHow === "time" ? "time up" : "submitted") : "NOT submitted");
console.log(pad("student", 16), pad("exam", 18), pad("score", 10), pad("min", 6), pad("hints", 6), "status");
for (const r of rows) {
  const hints = r.tasks.reduce((a, t) => a + t.hints, 0);
  console.log(pad(r.user, 16), pad(r.world, 18), pad(`${r.earned}/${r.total}`, 10), pad(r.minutesUsed, 6), pad(hints, 6), status(r));
  if (detail) {
    for (const t of r.tasks) {
      const extra = [t.answer != null ? `answer: ${t.answer}` : (t.question ? "no answer" : ""),
        t.expected && t.earned < t.points ? `expected: ${t.expected}` : "", t.hints ? `${t.hints} hint${t.hints > 1 ? "s" : ""}` : ""].filter(Boolean).join(" · ");
      console.log(`   ${String(t.n).padStart(2)}. ${pad(`${t.earned}/${t.points}`, 8)} ${t.id}${extra ? "   " + extra : ""}`);
    }
    console.log(`   ${r.commands} commands typed\n`);
  }
}

if (csvPath) {
  const ids = rows[0] ? rows[0].tasks.map((t) => t.id) : [];
  const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [["student", "exam", "score", "out_of", "minutes", "status", ...ids.map((i) => "task:" + i), "hints"].map(q).join(",")];
  for (const r of rows) {
    lines.push([r.user, r.world, r.earned, r.total, r.minutesUsed, status(r), ...r.tasks.map((t) => t.earned),
      r.tasks.reduce((a, t) => a + t.hints, 0)].map(q).join(","));
  }
  writeFileSync(csvPath, lines.join("\n") + "\n");
  console.log(`\nWrote ${csvPath}`);
}
