#!/usr/bin/env node
// Serve the built exam site (dist/) the way Vercel does, on this machine: the password
// middleware, vercel.json's headers, clean URLs, and /api/results with a memory store
// (records are gone when it stops). For tests and practice, never for a real exam.
//
//   node tools/serve-site.mjs [port]     EXAM_PASSWORD and TEACHER_TOKEN from the environment;
//                                        no EXAM_PASSWORD: no password asked
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { handle } from "../api/_results.js";
import { memory } from "../api/_store.js";
import middleware from "../middleware.js";

const root = new URL("../", import.meta.url);
const dist = new URL("dist/", root);
const port = Number(process.argv[2] || process.env.PORT || 8765);
const headers = Object.fromEntries(JSON.parse(readFileSync(new URL("vercel.json", root), "utf8")).headers[0].headers.map((h) => [h.key, h.value]));
const TYPES = { html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8", json: "application/json" };
const store = memory();
const open = !process.env.EXAM_PASSWORD;

async function respond(req, res) {
  const url = new URL(req.url, `http://localhost:${port}`);
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const request = new Request(url, { method: req.method, headers: req.headers, body: ["GET", "HEAD"].includes(req.method) ? undefined : Buffer.concat(chunks) });
  let out;
  if (!open) {
    const gate = middleware(request);
    if (gate.headers.get("x-middleware-next") !== "1") out = gate;
  }
  if (!out && url.pathname === "/api/results") out = await handle(request, { store, teacherToken: process.env.TEACHER_TOKEN });
  if (!out) {
    let path = decodeURIComponent(url.pathname).replace(/^\/+/, "") || "index.html";
    if (!path.includes(".")) path += ".html";
    const file = new URL(path, dist);
    if (path.includes("..") || !existsSync(file) || !statSync(file).isFile()) out = new Response("Not found", { status: 404 });
    else out = new Response(readFileSync(file), { headers: { "content-type": TYPES[path.split(".").pop()] || "application/octet-stream" } });
  }
  res.writeHead(out.status, { ...headers, ...Object.fromEntries(out.headers) });
  res.end(Buffer.from(await out.arrayBuffer()));
}

createServer((req, res) => respond(req, res).catch((e) => { res.writeHead(500); res.end(String(e)); }))
  .listen(port, () => console.log(`Exam site on http://localhost:${port}${open ? " (no password)" : ""}; results kept in memory until this stops.`));
