#!/usr/bin/env node
// Make exam codes for the exam site: node tools/codes.mjs 30 --exam advanced-final > roster.csv
// With --exam, the codes start with that exam's prefix from site/config.json (the one in the
// folder you run it from, else this repo's; --config <file> to name another), so a code
// opens only its own exam. Fill in the student column and keep the file on your own
// machine (never commit it).
// The grader turns codes back into names with: tools/grade.mjs --roster roster.csv ...
import { readFileSync, existsSync } from "node:fs";
import { randomInt } from "node:crypto";
(0, eval)(readFileSync(new URL("../web/codes.js", import.meta.url), "utf8"));
const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const n = Number(args.find((a, i) => !a.startsWith("--") && !["--exam", "--config"].includes(args[i - 1])) || 30);
const usage = "usage: node tools/codes.mjs <how many> [--exam <exam id>] [--config site/config.json]";
if (!(n > 0 && n <= 1000)) { console.error(usage); process.exit(2); }
let prefix = null;
const exam = flag("--exam");
if (exam) {
  const path = flag("--config") || (existsSync("site/config.json") ? "site/config.json" : new URL("../site/config.json", import.meta.url));
  const e = (JSON.parse(readFileSync(path, "utf8")).exams || {})[exam];
  if (!e) { console.error(`codes: no exam "${exam}" in ${path}`); process.exit(2); }
  if (!e.prefix) { console.error(`codes: "${exam}" has no "prefix" in ${path}; give it one letter, like "A"`); process.exit(2); }
  prefix = e.prefix;
}
const codes = new Set();
while (codes.size < n) codes.add(globalThis.PacTerminusCodes.make(randomInt, prefix));
console.log("code,student");
for (const c of codes) console.log(`${c},`);
