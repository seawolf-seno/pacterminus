// OmaMastery's class folders (~/Classes/<class>/), read and appended the way OmaMastery
// does it, so exam levels land in the class's own log:
//   roster.toml  [[student]] name = "...": a real class's students (private, owner-only).
//                mastery.csv knows students by this name, so exam rows must use it too.
//   plan.toml    [[objective]] id = "...": the learning objectives.
//   mastery.csv  date,student,objective,level,evidence: append-only; levels are words.
// Code reads roster.toml and mastery.csv; nothing here prints a name it didn't need to.
import { readFileSync, writeFileSync, existsSync, statSync, renameSync, chmodSync } from "node:fs";
import { join } from "node:path";

export const LEVELS = ["Not yet", "Beginning", "Developing", "Proficient", "Extending"];

// The string values of each [[table]] entry: enough TOML for roster.toml and plan.toml.
function tablesOf(path, table) {
  const out = [];
  let cur = null;
  for (const raw of readFileSync(path, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith("[")) { cur = line === `[[${table}]]` ? {} : null; if (cur) out.push(cur); continue; }
    const m = cur && line.match(/^([A-Za-z0-9_-]+)\s*=\s*("(?:[^"\\]|\\.)*"|'[^']*')/);
    if (m) cur[m[1]] = m[2].startsWith('"') ? JSON.parse(m[2]) : m[2].slice(1, -1);
  }
  return out;
}

export function readClass(dir) {
  for (const f of ["roster.toml", "plan.toml"]) if (!existsSync(join(dir, f))) throw new Error(`${dir} has no ${f}: is it an OmaMastery class folder?`);
  const students = tablesOf(join(dir, "roster.toml"), "student").map((s) => String(s.name || "").trim()).filter(Boolean);
  const objectives = tablesOf(join(dir, "plan.toml"), "objective").map((o) => String(o.id || "").trim()).filter(Boolean);
  return { dir, students, objectives, mastery: join(dir, "mastery.csv") };
}

// OmaMastery's csvField: newlines become spaces, quoted only when it holds a comma or quote.
export function csvField(value) {
  const clean = String(value ?? "").replace(/[\r\n]/g, " ");
  return /[,"]/.test(clean) ? `"${clean.replace(/"/g, '""')}"` : clean;
}
export const csvLine = (fields) => fields.map(csvField).join(",");

export function parseCsv(text) {
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += ch;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((f) => f.trim()));
}

// Rows ({date, student, objective, level, evidence}) that would be wrong in this class.
export function problems(klass, rows) {
  const names = new Set(klass.students), ids = new Set(klass.objectives);
  const out = [];
  rows.forEach((r, i) => {
    const where = `row ${i + 1}`;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date)) out.push(`${where}: the date should look like 2026-12-17`);
    if (!names.has(r.student)) out.push(`${where}: a student who isn't in the class's roster.toml (names must match it exactly)`);
    if (!ids.has(r.objective)) out.push(`${where}: objective "${r.objective}" isn't in the class's plan.toml`);
    if (!LEVELS.includes(r.level)) out.push(`${where}: "${r.level}" isn't a level (${LEVELS.join(", ")})`);
  });
  return out;
}

// Append to the class's mastery.csv as OmaMastery does: header if new, written beside it and
// renamed, owner-only. A row that's already there (every field the same) isn't added twice.
export function appendMastery(klass, rows) {
  let text = existsSync(klass.mastery) ? readFileSync(klass.mastery, "utf8") : "";
  const have = new Set(parseCsv(text).map((r) => r.map((f) => f.trim()).join("\u0000")));
  if (!text) text = "date,student,objective,level,evidence\n";
  if (!text.endsWith("\n")) text += "\n";
  let added = 0;
  for (const r of rows) {
    const fields = [r.date, r.student, r.objective, r.level, r.evidence];
    const k = fields.map((f) => String(f ?? "").replace(/[\r\n]/g, " ").trim()).join("\u0000");
    if (have.has(k)) continue;
    have.add(k);
    text += csvLine(fields) + "\n";
    added++;
  }
  if (added) {
    const mode = existsSync(klass.mastery) ? statSync(klass.mastery).mode & 0o777 : 0o600;
    const tmp = klass.mastery + ".pacterminus-tmp";
    writeFileSync(tmp, text, { mode: mode & 0o600 || 0o600 });
    chmodSync(tmp, mode & 0o600 || 0o600);
    renameSync(tmp, klass.mastery);
  }
  return { added, skipped: rows.length - added };
}

// A review file's rows (the --mastery output, possibly edited by the teacher).
export function readRows(path) {
  const rows = parseCsv(readFileSync(path, "utf8"));
  const head = rows[0] && rows[0].map((h) => h.trim());
  if (!head || head.join(",") !== "date,student,objective,level,evidence") throw new Error(`${path}: expected the header date,student,objective,level,evidence`);
  return rows.slice(1).map(([date, student, objective, level, evidence]) => ({ date: (date || "").trim(), student: (student || "").trim(), objective: (objective || "").trim(), level: (level || "").trim(), evidence: (evidence || "").trim() }));
}
