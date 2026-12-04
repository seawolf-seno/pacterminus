#!/usr/bin/env node
// Make exam codes for the exam site: node tools/codes.mjs 30 > roster.csv
// Fill in the student column and keep the file on your own machine (never commit it).
// The grader turns codes back into names with: tools/grade.mjs --roster roster.csv ...
import { readFileSync } from "node:fs";
import { randomInt } from "node:crypto";
(0, eval)(readFileSync(new URL("../web/codes.js", import.meta.url), "utf8"));
const n = Number(process.argv[2] || 30);
if (!(n > 0 && n <= 1000)) { console.error("usage: node tools/codes.mjs <how many>"); process.exit(2); }
const codes = new Set();
while (codes.size < n) codes.add(globalThis.PacTerminusCodes.make(randomInt));
console.log("code,student");
for (const c of codes) console.log(`${c},`);
