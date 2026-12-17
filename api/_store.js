// Where handed-in records wait for the teacher. One hash per exam (code -> record), so
// "first record for a code wins" is one atomic HSETNX.
//
// On Vercel: a Redis store with a REST API (Upstash, from the Vercel Marketplace), linked to
// the project, which sets KV_REST_API_URL and KV_REST_API_TOKEN (or UPSTASH_REDIS_REST_URL
// and UPSTASH_REDIS_REST_TOKEN). Plain fetch: no packages.
// Elsewhere (tests, tools/serve-site.mjs): memory(), gone when the process stops.
const key = (exam) => `pacterminus:results:${exam}`;

export function redisRest(url, token) {
  const call = async (...command) => {
    const res = await fetch(url, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(command) });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || body.error) throw new Error(`store: ${body.error || res.status}`);
    return body.result;
  };
  return {
    async add(exam, code, value, seconds) {
      const added = (await call("HSETNX", key(exam), code, value)) === 1;
      if (added) await call("EXPIRE", key(exam), seconds);
      return added;
    },
    get: (exam, code) => call("HGET", key(exam), code),
    async all(exam) {
      const flat = (await call("HGETALL", key(exam))) || [];
      const out = {};
      for (let i = 0; i < flat.length; i += 2) out[flat[i]] = flat[i + 1];
      return out;
    },
    remove: async (exam, code) => (await call("HDEL", key(exam), code)) === 1 ? 1 : 0,
    async clear(exam) {
      const n = Number(await call("HLEN", key(exam))) || 0;
      await call("DEL", key(exam));
      return n;
    },
  };
}

export function memory() {
  const exams = new Map();
  const of = (exam) => exams.get(exam) || exams.set(exam, new Map()).get(exam);
  return {
    async add(exam, code, value) { const m = of(exam); if (m.has(code)) return false; m.set(code, value); return true; },
    get: async (exam, code) => of(exam).get(code) ?? null,
    all: async (exam) => Object.fromEntries(of(exam)),
    remove: async (exam, code) => (of(exam).delete(code) ? 1 : 0),
    clear: async (exam) => { const n = of(exam).size; exams.delete(exam); return n; },
  };
}

export function fromEnv(env = process.env) {
  const url = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL;
  const token = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? redisRest(url, token) : null;
}
