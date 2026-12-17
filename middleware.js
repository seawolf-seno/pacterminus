// Password gate for the exam site on Vercel (Routing Middleware). Every request needs
// the password in EXAM_PASSWORD, a sensitive environment variable on the project.
// The browser asks once and remembers it for the visit; any username works.
// The teacher's grader reaches /api/ with TEACHER_TOKEN instead (Authorization: Bearer).
export const config = { matcher: "/:path*" };

const REALM = 'Basic realm="PacTerminus Exams", charset="UTF-8"';

function sameText(a, b) {
  // compare without stopping early, so timing doesn't hint at the password
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

export function passwordFrom(header) {
  const [scheme, encoded] = String(header || "").split(" ");
  if (scheme !== "Basic" || !encoded) return null;
  try {
    const bytes = Uint8Array.from(atob(encoded), (ch) => ch.charCodeAt(0));
    const text = new TextDecoder().decode(bytes);
    return text.slice(text.indexOf(":") + 1);
  } catch (e) {
    return null;
  }
}

export default function middleware(request) {
  const password = process.env.EXAM_PASSWORD;
  if (!password) {
    return new Response("The exam site isn't open yet.", { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  const auth = request.headers.get("authorization");
  const given = passwordFrom(auth);
  const teacher = process.env.TEACHER_TOKEN;
  const [scheme, token] = String(auth || "").split(" ");
  const isTeacher = !!teacher && scheme === "Bearer" && !!token && sameText(token, teacher)
    && new URL(request.url).pathname.startsWith("/api/");
  if (isTeacher || (given !== null && sameText(given, password))) {
    // let the request through to the site (what next() from @vercel/functions returns)
    return new Response(null, { headers: { "x-middleware-next": "1" } });
  }
  return new Response("Password needed. Ask your teacher.", {
    status: 401,
    headers: { "WWW-Authenticate": REALM, "Cache-Control": "no-store" },
  });
}
