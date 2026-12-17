// Results straight to the teacher (docs/exam-site.md, "Results"). The exam page sends a
// student's record here when they hand in; the teacher's grader collects every record for
// an exam with --collect. The store is passed in (api/_store.js), so tests and the local
// server (tools/serve-site.mjs) use the same rules as the site.
//
//   POST   /api/results                  a handed-in record (the site password, like every page)
//   GET    /api/results?exam=ID          every record for an exam      (teacher token)
//   DELETE /api/results?exam=ID[&code=C] one code's record, or them all (teacher token)
//
// The server keeps what was handed in and nothing else: no score, no answer key, no names
// (records carry an exam code). The first record for a code stays; a different one for the
// same code is refused, so a classmate with the site password can't replace it.
import "../web/codes.js"; // sets globalThis.PacTerminusCodes

const LIMIT = 512 * 1024; // the largest December 2026 record was 37 KB
export const KEEP_SECONDS = 30 * 24 * 3600; // records nobody collects go after 30 days
const C = globalThis.PacTerminusCodes;

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const sameText = (a, b) => {
  a = String(a); b = String(b);
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
};
export const isTeacher = (request, token) => {
  const [scheme, given] = String(request.headers.get("authorization") || "").split(" ");
  return !!token && scheme === "Bearer" && !!given && sameText(given, token);
};
const examId = (v) => (/^[a-z0-9][a-z0-9-]{0,63}$/.test(String(v || "")) ? String(v) : null);

// What the deployed site offers, from its own site-config.js (only open exams are in it).
// The browser's password goes along, since every page is behind it.
export async function siteFromSelf(request) {
  const res = await fetch(new URL("/site-config.js", request.url), { headers: { authorization: request.headers.get("authorization") || "" } });
  if (!res.ok) throw new Error(`site-config.js: ${res.status}`);
  const text = await res.text();
  return JSON.parse(text.slice(text.indexOf("=") + 1).trim().replace(/;\s*$/, ""));
}

// A record as the exam page's game.record() makes it, handed in, for this code.
function problem(rec) {
  if (!rec || typeof rec !== "object" || Array.isArray(rec)) return "not a record";
  if (rec.kind !== "pacterminus-exam" || rec.format !== 1) return "not a PacTerminus exam record";
  if (!examId(rec.world)) return "no exam";
  if (!C.normalize(rec.user) || C.normalize(rec.user) !== rec.user) return "not an exam code";
  if (!Array.isArray(rec.log) || rec.log.some((e) => !e || typeof e.line !== "string" || typeof e.t !== "number")) return "no command log";
  if (!rec.submittedAt) return "not handed in";
  return null;
}

export async function handle(request, { store, teacherToken, site = siteFromSelf }) {
  const url = new URL(request.url);
  try {
    if (request.method === "POST") {
      const text = await request.text();
      if (text.length > LIMIT) return json(413, { error: "That record is too large. Save your results file instead." });
      let rec;
      try { rec = JSON.parse(text); } catch (e) { return json(400, { error: "not JSON" }); }
      const bad = problem(rec);
      if (bad) return json(400, { error: bad });
      let config;
      try { config = await site(request); } catch (e) { return json(503, { error: "The site can't check which exams are open right now." }); }
      const exam = (config.exams || {})[rec.world];
      if (!exam || !exam.open) return json(403, { error: "That exam isn't open." });
      if (!exam.collect) return json(403, { error: "This exam takes results as files." });
      if (exam.prefix && rec.user[0] !== exam.prefix) return json(400, { error: "That code is for a different exam." });
      const stored = JSON.stringify({ receivedAt: Date.now(), record: rec });
      if (await store.add(rec.world, rec.user, stored, KEEP_SECONDS)) return json(201, { ok: true, code: rec.user });
      // Already there: the same record again is fine (a retry after a dropped answer).
      const had = JSON.parse(await store.get(rec.world, rec.user) || "null");
      if (had && JSON.stringify(had.record) === JSON.stringify(rec)) return json(200, { ok: true, code: rec.user, again: true });
      return json(409, { error: "Your teacher already has a different hand-in for this code." });
    }
    if (request.method === "GET" || request.method === "DELETE") {
      if (!teacherToken) return json(503, { error: "TEACHER_TOKEN isn't set on the site." });
      if (!isTeacher(request, teacherToken)) return json(401, { error: "teacher token needed" });
      const exam = examId(url.searchParams.get("exam"));
      if (!exam) return json(400, { error: "?exam=ID needed" });
      if (request.method === "GET") {
        const all = await store.all(exam);
        const records = Object.values(all).map((v) => JSON.parse(v)).sort((a, b) => a.receivedAt - b.receivedAt);
        return json(200, { exam, records });
      }
      const code = url.searchParams.get("code");
      if (code != null) {
        const c = C.normalize(code);
        if (!c) return json(400, { error: "not an exam code" });
        return json(200, { exam, removed: await store.remove(exam, c) });
      }
      return json(200, { exam, removed: await store.clear(exam) });
    }
    return json(405, { error: "POST, GET or DELETE" });
  } catch (e) {
    return json(502, { error: "The results store didn't answer. Try again." });
  }
}
