#!/usr/bin/env node
// The teacher's side of results sent straight from the exam site (api/results.js).
// grade.mjs --collect uses this to download records; on its own it lists or clears them:
//
//   node tools/results.mjs list  <exam>          codes handed in so far
//   node tools/results.mjs clear <exam> <code>   let one student hand in again (a retake)
//   node tools/results.mjs clear <exam> --all    remove every record for the exam
//
// The site's address and the teacher token come from ~/Exams/site.env (or --site-env FILE,
// or the environment), which stays on the teacher's machine:
//   EXAM_SITE=https://pacterminus-exams.vercel.app
//   TEACHER_TOKEN=...
import { readFileSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export function siteSettings(file) {
  const path = file || join(homedir(), "Exams", "site.env");
  const vars = {};
  if (existsSync(path)) {
    for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
      if (m) vars[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
  const site = process.env.EXAM_SITE || vars.EXAM_SITE;
  const token = process.env.TEACHER_TOKEN || vars.TEACHER_TOKEN;
  if (!site || !token) throw new Error(`Set EXAM_SITE and TEACHER_TOKEN in ${path} (see docs/exam-site.md, "Results").`);
  return { site: site.replace(/\/+$/, ""), token };
}

async function call(settings, method, query) {
  const res = await fetch(`${settings.site}/api/results?${new URLSearchParams(query)}`, { method, headers: { authorization: `Bearer ${settings.token}` } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} /api/results: ${body.error || res.status}`);
  return body;
}
// [{ receivedAt, record }], oldest first
export const fetchResults = async (settings, exam) => (await call(settings, "GET", { exam })).records;
export const clearResults = async (settings, exam, code) => (await call(settings, "DELETE", code ? { exam, code } : { exam })).removed;

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const i = args.indexOf("--site-env");
  const envFile = i >= 0 ? args.splice(i, 2)[1] : null;
  const [what, exam, code] = args;
  try {
    const s = siteSettings(envFile);
    if (what === "list" && exam) {
      const recs = await fetchResults(s, exam);
      console.log(recs.length ? recs.map((r) => `${r.record.user}  handed in ${new Date(r.record.submittedAt).toLocaleString()}`).join("\n") : `No records for ${exam}.`);
    } else if (what === "clear" && exam && code) {
      const n = await clearResults(s, exam, code === "--all" ? null : code);
      console.log(`Removed ${n} record${n === 1 ? "" : "s"} for ${exam}${code === "--all" ? "" : " " + code}.`);
    } else {
      console.error("usage: node tools/results.mjs list <exam> | clear <exam> <code|--all> [--site-env FILE]");
      process.exit(2);
    }
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
