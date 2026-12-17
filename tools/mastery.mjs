#!/usr/bin/env node
// Add an exam's reviewed mastery levels to the class's OmaMastery log.
//
//   node tools/grade.mjs ... --class ~/Classes/<class> --mastery review.csv   suggested levels
//   (open review.csv, change any level you disagree with, delete rows you don't want)
//   node tools/mastery.mjs add review.csv --class ~/Classes/<class> [--dry-run]
//
// Every row is checked first (student named as in the class's roster.toml, objective in its
// plan.toml, a real level, an ISO date); if any is wrong nothing is added. Rows already in
// mastery.csv aren't added again, so running it twice is safe. OmaMastery picks the new
// levels up at once, and OmaLocker's send-levels takes them to each student's Locker.
import { readClass, readRows, problems, appendMastery } from "./classes.mjs";

const args = process.argv.slice(2);
const i = args.indexOf("--class");
const classDir = i >= 0 ? args[i + 1] : null;
const dry = args.includes("--dry-run");
const [what, file] = args.filter((a, j) => !a.startsWith("--") && j !== i + 1);
if (what !== "add" || !file || !classDir) {
  console.error("usage: node tools/mastery.mjs add review.csv --class ~/Classes/<class> [--dry-run]");
  process.exit(2);
}
try {
  const klass = readClass(classDir);
  const rows = readRows(file);
  const bad = problems(klass, rows);
  if (bad.length) {
    console.error(`Nothing added: ${bad.length} problem${bad.length === 1 ? "" : "s"} in ${file}:\n  ` + bad.join("\n  "));
    process.exit(1);
  }
  if (dry) {
    console.log(`${rows.length} rows check out against ${classDir}. Nothing added (--dry-run).`);
  } else {
    const { added, skipped } = appendMastery(klass, rows);
    console.log(`Added ${added} level${added === 1 ? "" : "s"} to ${klass.mastery}${skipped ? ` (${skipped} already there)` : ""}.`);
  }
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
