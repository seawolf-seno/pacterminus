// Vercel Function for /api/results (the rules are in _results.js). Behind the password
// middleware like every page; reading or clearing records also needs TEACHER_TOKEN.
import { handle } from "./_results.js";
import { fromEnv } from "./_store.js";

async function results(request) {
  const store = fromEnv();
  if (!store) return new Response(JSON.stringify({ error: "No results store is linked to the site." }), { status: 503, headers: { "content-type": "application/json", "cache-control": "no-store" } });
  return handle(request, { store, teacherToken: process.env.TEACHER_TOKEN });
}

export const GET = results, POST = results, DELETE = results;
