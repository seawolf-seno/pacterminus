#!/usr/bin/env node
// Build the password-protected exam site into dist/ (Vercel runs this; see vercel.json).
// The site holds only what a student's browser needs: never keys/ (the answers), never
// the quest, and only the exams that site/config.json marks open. It fails if anything
// from a keys/ folder ends up in dist/.
//
// Exams kept in a private repo: set PACTERMINUS_EXTRA to that repo's folder. Its
// site/config.json replaces this one; its exams/*.js and keys/ are used as well.
import { readFileSync, writeFileSync, mkdirSync, rmSync, copyFileSync, readdirSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const root = new URL("../", import.meta.url);
const at = (p) => new URL(p, root);
const extra = process.env.PACTERMINUS_EXTRA ? pathToFileURL(resolve(process.env.PACTERMINUS_EXTRA) + "/") : null;
const dist = at("dist/");
const config = JSON.parse(readFileSync(extra ? new URL("site/config.json", extra) : at("site/config.json"), "utf8"));
// Where each exam's world file is: in web/ here, or exams/ in the private repo.
const FILES = { "foundations-final": at("web/exam-foundations.js") };
if (extra && existsSync(new URL("exams/", extra)))
  for (const f of readdirSync(new URL("exams/", extra)).filter((f) => f.endsWith(".js"))) FILES[f.replace(/^exam-/, "").replace(/\.js$/, "")] = new URL("exams/" + f, extra);
const fileFor = (id, e) => (e.file ? (extra ? new URL("exams/" + e.file, extra) : at("web/" + e.file)) : FILES[id]);

// Closed exams aren't built at all, so nobody can read them before the day.
const open = Object.fromEntries(Object.entries(config.exams).filter(([, e]) => e.open));
const exams = [];
for (const [id, e] of Object.entries(open)) {
  const src = fileFor(id, e);
  if (!src || !existsSync(src)) throw new Error(`site config: no exam file for "${id}" (set "file", or name it exams/exam-${id}.js)`);
  const name = src.pathname.split("/").pop();
  if (!exams.some((x) => x.name === name)) exams.push({ name, src });
}

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist);
for (const f of ["engine.js", "art.js", "ui.js", "style.css", "codes.js"]) copyFileSync(at("web/" + f), new URL(f, dist));
for (const x of exams) copyFileSync(x.src, new URL(x.name, dist));
for (const f of ["index.html", "site.js", "site.css"]) copyFileSync(at("site/" + f), new URL(f, dist));
// "collect": true sends each record to /api/results on hand-in (api/, docs/exam-site.md).
// Prefixes: one letter from the code alphabet, a different one for every exam.
(0, eval)(readFileSync(at("web/codes.js"), "utf8"));
const seen = {};
for (const [id, e] of Object.entries(config.exams)) {
  if (e.prefix == null) continue;
  if (String(e.prefix).length !== 1 || !globalThis.PacTerminusCodes.ALPHABET.includes(e.prefix)) throw new Error(`site config: ${id}'s prefix must be one letter from ${globalThis.PacTerminusCodes.ALPHABET}`);
  if (seen[e.prefix]) throw new Error(`site config: ${id} and ${seen[e.prefix]} share the prefix ${e.prefix}`);
  seen[e.prefix] = id;
}
const shown = { ...config, exams: Object.fromEntries(Object.entries(open).map(([id, e]) => [id, { title: e.title, open: true, minutes: e.minutes, ...(e.prefix ? { prefix: e.prefix } : {}), ...(e.collect ? { collect: true } : {}) }])) };
writeFileSync(new URL("site-config.js", dist), `window.PACTERMINUS_SITE = ${JSON.stringify(shown, null, 1)};\n`);

// play.html: the game page with the site's scripts instead of the quest's.
let page = readFileSync(at("web/index.html"), "utf8");
const scripts = ["site-config.js", "codes.js", "engine.js", ...exams.map((x) => x.name), "art.js", "ui.js"].map((s) => `<script src="${s}"></script>`).join("\n");
page = page.replace(/(<script src="[^"]+"><\/script>\n?)+/, scripts + "\n");
if (page.includes("world.js")) throw new Error("play.html still loads the quest");
writeFileSync(new URL("play.html", dist), page);

// No answers in the site: nothing from a keys/ folder may appear in any built file.
const built = readdirSync(dist).map((f) => readFileSync(new URL(f, dist), "utf8")).join("\n");
// (This repo's keys/ isn't in git, so on Vercel only a private repo's keys/ is compared.)
for (const dir of [at("keys/"), extra && new URL("keys/", extra)].filter((d) => d && existsSync(d))) {
  for (const k of readdirSync(dir)) {
    const key = readFileSync(new URL(k, dir), "utf8");
    const lines = key.split("\n").map((l) => l.trim()).filter((l) => l.length > 30 && !l.startsWith("//") && !/^(\}\)\(typeof window|\(function|"use strict")/.test(l));
    for (const l of lines) if (built.includes(l)) throw new Error(`dist/ contains a line from keys/${k}: ${l}`);
  }
}
if (/PacTerminusKeys\s*\[[^\]]+\]\s*=/.test(built)) throw new Error("dist/ registers an answer key");
// And each exam as the browser builds it: tasks without checks or answers.
globalThis.window = undefined;
for (const f of ["engine.js", ...exams.map((x) => x.name)]) (0, eval)(readFileSync(new URL(f, dist), "utf8"));
for (const id of Object.keys(open)) {
  if (!globalThis.PacTerminusWorlds[id]) throw new Error(`${id}: its exam file doesn't register a world with that id`);
  const w = globalThis.PacTerminusWorlds[id]({ user: "ABCD-EFGH" });
  for (const t of w.exam.tasks) if (t.check || t.answer || t.expected) throw new Error(`dist/ ${id} task ${t.id} has its answer`);
}
console.log(`Built dist/ with ${Object.keys(open).join(", ") || "no open exams"}: ${readdirSync(dist).sort().join(", ")}`);
