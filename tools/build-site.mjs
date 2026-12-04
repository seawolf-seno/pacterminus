#!/usr/bin/env node
// Build the password-protected exam site into dist/ (Vercel runs this; see vercel.json).
// The site holds only what a student's browser needs: never keys/ (the answers) and
// never the quest. It fails if anything from keys/ ends up in dist/.
import { readFileSync, writeFileSync, mkdirSync, rmSync, copyFileSync, readdirSync, existsSync } from "node:fs";

const root = new URL("../", import.meta.url);
const at = (p) => new URL(p, root);
const dist = at("dist/");
const config = JSON.parse(readFileSync(at("site/config.json"), "utf8"));
const EXAM_FILES = { "foundations-final": "exam-foundations.js" };

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist);
for (const id of Object.keys(config.exams)) if (!EXAM_FILES[id]) throw new Error(`site/config.json: no exam file for "${id}"`);
const exams = [...new Set(Object.keys(config.exams).map((id) => EXAM_FILES[id]))];

for (const f of ["engine.js", "art.js", "ui.js", "style.css", "codes.js", ...exams]) copyFileSync(at("web/" + f), new URL(f, dist));
for (const f of ["index.html", "site.js", "site.css"]) copyFileSync(at("site/" + f), new URL(f, dist));
writeFileSync(new URL("site-config.js", dist), `window.PACTERMINUS_SITE = ${JSON.stringify(config, null, 1)};\n`);

// play.html: the game page with the site's scripts instead of the quest's.
let page = readFileSync(at("web/index.html"), "utf8");
const scripts = ["site-config.js", "codes.js", "engine.js", ...exams, "art.js", "ui.js"].map((s) => `<script src="${s}"></script>`).join("\n");
page = page.replace(/(<script src="[^"]+"><\/script>\n?)+/, scripts + "\n");
if (page.includes("world.js")) throw new Error("play.html still loads the quest");
writeFileSync(new URL("play.html", dist), page);

// No answers in the site: nothing from keys/ may appear in any built file.
const built = readdirSync(dist).map((f) => readFileSync(new URL(f, dist), "utf8")).join("\n");
// (keys/ isn't in git, so on Vercel there is nothing to compare; the task check below still runs.)
for (const k of existsSync(at("keys/")) ? readdirSync(at("keys/")) : []) {
  const key = readFileSync(at("keys/" + k), "utf8");
  const lines = key.split("\n").map((l) => l.trim()).filter((l) => l.length > 30 && !l.startsWith("//") && !/^(\}\)\(typeof window|\(function|"use strict")/.test(l));
  for (const l of lines) if (built.includes(l)) throw new Error(`dist/ contains a line from keys/${k}: ${l}`);
}
if (/PacTerminusKeys\s*\[[^\]]+\]\s*=/.test(built)) throw new Error("dist/ registers an answer key");
// And the exam as the browser builds it: tasks without checks or answers.
globalThis.window = undefined;
for (const f of ["engine.js", ...exams]) (0, eval)(readFileSync(new URL(f, dist), "utf8"));
for (const id of Object.keys(config.exams)) {
  const w = globalThis.PacTerminusWorlds[id]({ user: "ABCD-EFGH" });
  for (const t of w.exam.tasks) if (t.check || t.answer || t.expected) throw new Error(`dist/ ${id} task ${t.id} has its answer`);
}
console.log(`Built dist/: ${readdirSync(dist).sort().join(", ")}`);
