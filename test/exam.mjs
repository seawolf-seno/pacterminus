// Exam mode: takes the Foundations final, checks scoring, hints, the time limit,
// submit, and that the teacher's replay gives the same score. Run: node test/exam.mjs
import { readFileSync, existsSync } from "node:fs";
import assert from "node:assert/strict";
const web = new URL("../web/", import.meta.url);
for (const f of ["engine.js", "exam-foundations.js"]) (0, eval)(readFileSync(new URL(f, web), "utf8"));
// The answer key isn't in git (keys/ stays on the teacher's machine); without it there's nothing to grade.
const KEY = new URL("../keys/foundations-final.js", import.meta.url);
if (!existsSync(KEY)) { console.log("SKIP exam: no keys/foundations-final.js on this machine"); process.exit(0); }
(0, eval)(readFileSync(KEY, "utf8"));
const { createGame, grade } = globalThis.PacTerminus;
const world = globalThis.PacTerminusWorlds["foundations-final"];

const variant = (user) => world({ user }).variant;
const userWhere = (ok) => { for (let i = 1; ; i++) if (ok(variant("student" + i))) return "student" + i; };

let clock = 1_000_000;
const now = () => clock;
const play = (game, lines) => lines.map((l) => { clock += 5000; return game.run(l); });

// ---- full marks, worked out from this student's own variant ----------------------
const perfect = (v) => [
  "cat README.txt", "pwd", "answer 1 /wolf-post/newsroom/",
  "mkdir stories",
  ...Object.entries(world.storyFiles).map(([id, f]) => (id === v.typo
    ? `mv inbox/${f.bad} stories/${f.good}` : `mv inbox/${f.good} stories`)),
  "mv inbox/photo-pier.jpg photos", "mv inbox/photo-concert.jpg photos", "mv inbox/photo-mud-pit.jpg photos",
  "rm inbox/spam-free-hoodies.txt inbox/spam-win-a-phone.txt inbox/spam-click-here.txt",
  "rm inbox/spam-free-hoodies.txt inbox/spam-win-a-phone.txt inbox/spam-click-here.txt", // rm asks first
  "cp issue-final.txt /seawolf-campus/print-shop",
  "cd ../archive", "ls -a", `cat ${v.note}`, `answer 7 ${v.password.toUpperCase()}`,
  "grep deadline style-guide.txt", "grep -i deadline style-guide.txt", `answer 8 ${v.deadline} p.m.`,
  `cd ${v.glasses}`, "ls", "pwd", `answer 10 /wolf-post/archive/${v.glasses}`,
];
const best = createGame(world, { user: "student01", now });
best.begin();
play(best, [...perfect(variant("student01")), "hint 3"]);
let sc = best.score();
assert.equal(sc.total, 100);
assert.equal(sc.earned, 100, JSON.stringify(sc.tasks.filter((t) => t.earned < t.points)));
assert.equal(sc.tasks.find((t) => t.id === "move-stories").hints, 1);
assert.ok(!best.isSubmitted());
const out = play(best, ["submit", "submit"]).flat();
assert.ok(out.some((o) => o.submitted), "submit signal");
assert.ok(best.isSubmitted());
assert.match(best.run("rm issue-final.txt")[0].text, /handed in/);
assert.equal(best.score().earned, 100, "nothing changes after submit");

// The teacher's replay of the record gives the same result.
const rec = JSON.parse(JSON.stringify(best.record()));
assert.equal(rec.kind, "pacterminus-exam");
assert.ok(!("score" in rec) && !("earned" in rec), "record carries no score");
const g = grade(world, rec);
assert.equal(g.earned, 100);
assert.ok(g.submitted && g.versionMatches);

// Every student's own perfect run scores 100; a classmate's answers don't carry over.
for (let i = 2; i <= 12; i++) {
  const user = "student" + String(i).padStart(2, "0"), v = variant(user);
  const g1 = createGame(world, { user, now }); g1.begin(); play(g1, perfect(v));
  assert.equal(g1.score().earned, 100, user);
  assert.equal(grade(world, g1.record()).earned, 100, user + " replay");
}
const [ua, ub] = (() => { for (let i = 1; ; i++) { const a = "student" + i, b = "student" + (i + 1);
  const va = variant(a), vb = variant(b);
  if (va.password !== vb.password && va.deadline !== vb.deadline && va.glasses !== vb.glasses) return [a, b]; } })();
const copier = createGame(world, { user: ub, now });
copier.begin();
play(copier, [`answer 7 ${variant(ua).password}`, `answer 8 ${variant(ua).deadline}`, `answer 10 /wolf-post/archive/${variant(ua).glasses}`]);
assert.equal(copier.score().earned, 0, "copied answers are wrong answers");
assert.ok(grade(world, { ...best.record(), user: "someone-else" }).earned < 100, "the grader rebuilds the record's own variant");

// ---- common mistakes: copies left behind, misspelling kept, rm too much -----------
const shakyUser = userWhere((v) => v.typo === "story-chapel");
const shaky = createGame(world, { user: shakyUser, now });
shaky.begin();
play(shaky, [
  "answer 1 ~", // not a full path
  "mkdir stories",
  "cp inbox/story-robotics.txt stories", // copied, not moved
  "mv inbox/story-food-drive.txt stories",
  "mv inbox/story-chaple.txt stories", // moved, name not fixed
  "mv inbox/photo-pier.jpg photos",
  "rm inbox/spam-click-here.txt inbox/photo-mud-pit.jpg", // deletes a photo too
  "rm inbox/spam-click-here.txt inbox/photo-mud-pit.jpg", // (rm asks first)
  "mv issue-final.txt /seawolf-campus/print-shop", // moved, not copied
  "answer 8 deadline", `answer 8 ${variant(shakyUser).deadline}`, // changed answer
  "restart",
]);
sc = shaky.score();
const pts = Object.fromEntries(sc.tasks.map((t) => [t.id, t.earned]));
assert.deepEqual(pts, {
  "home-path": 0, "make-stories": 5, "move-stories": 10, "move-photos": 3.3,
  "delete-spam": 0, "fix-name": 0, password: 0, deadline: 10, "send-issue": 5, glasses: 0,
});
assert.equal(sc.earned, 33.3);
assert.equal(shaky.record().answers.deadline, variant(shakyUser).deadline);
assert.ok(shaky.score().tasks.length === 10 && !shaky.isSubmitted(), "restart refused");
assert.equal(grade(world, shaky.record()).earned, 33.3, "replay matches");
assert.ok(!grade(world, shaky.record()).submitted);

// ---- asking before removing or replacing ---------------------------------------------
const lines = (game, l) => game.run(l).filter((e) => e.text != null).map((e) => e.text).join("\n");
const careful = createGame(world, { user: "student05", now });
careful.begin();
const asked = lines(careful, "rm inbox/spam-click-here.txt");
assert.match(asked, /^rm: remove inbox\/spam-click-here.txt\? There's no undo\. To go ahead, type the same command again/);
assert.ok(careful.exists("/wolf-post/newsroom/inbox/spam-click-here.txt"), "asking removes nothing");
// The question is the same for a file that matters, so it never hints which files are spam.
assert.equal(lines(careful, "rm masthead.txt").replace("masthead.txt", "X"), asked.replace("inbox/spam-click-here.txt", "X"));
lines(careful, "ls"); // anything else in between: it asks again
assert.match(lines(careful, "rm masthead.txt"), /There's no undo/);
assert.equal(lines(careful, "rm masthead.txt"), "", "the same line again goes ahead");
assert.ok(!careful.exists("/wolf-post/newsroom/masthead.txt"));
// mv or cp onto a file that exists asks; onto a new name or into a folder doesn't.
lines(careful, "mkdir stories");
assert.equal(lines(careful, "mv inbox/photo-concert.jpg photos"), "");
assert.equal(lines(careful, "mv inbox/photo-mud-pit.jpg photos/mud.jpg"), "");
assert.match(lines(careful, "cp inbox/photo-pier.jpg photos/photo-cover.jpg"), /already a file named photo-cover.jpg there; copying .* would replace it/);
assert.equal(lines(careful, "cp inbox/photo-pier.jpg photos/photo-cover.jpg"), "");
// The teacher's report: every file removed or replaced, with the command and time.
const lost = grade(world, careful.record()).lost;
assert.deepEqual(lost.map((x) => [x.path, x.how, x.line]), [
  ["/wolf-post/newsroom/masthead.txt", "removed", "rm masthead.txt"],
  ["/wolf-post/newsroom/photos/photo-cover.jpg", "replaced by inbox/photo-pier.jpg", "cp inbox/photo-pier.jpg photos/photo-cover.jpg"],
]);
assert.ok(lost.every((x) => typeof x.t === "number"));
// A record from before asking existed (no askFirst) replays as it was taken: one rm removes.
const before = createGame(world, { user: "student06", now, askFirst: false });
before.begin();
play(before, ["rm inbox/spam-click-here.txt"]);
const old = before.record(); delete old.askFirst;
assert.ok(!before.exists("/wolf-post/newsroom/inbox/spam-click-here.txt"));
assert.deepEqual(grade(world, old).lost.map((x) => x.path), ["/wolf-post/newsroom/inbox/spam-click-here.txt"], "old records replay without asking");
// A save from before asking existed keeps going without asking.
const oldSave = before.save(); delete oldSave.askFirst;
const resumed = createGame(world, { user: "student06", now, save: oldSave });
assert.equal(lines(resumed, "rm inbox/spam-free-hoodies.txt"), "");

// ---- time limit ------------------------------------------------------------------
const timed = createGame(world, { user: "student03", now, minutes: 1 });
timed.begin();
play(timed, ["mkdir stories"]);
assert.ok(timed.timeLeft() > 0);
clock += 60_000;
assert.ok(timed.expire().some((o) => o.submitted), "auto-submit when time is up");
assert.equal(timed.record().submittedHow, "time");
assert.match(timed.run("ls")[0].text, /handed in/);
assert.equal(grade(world, timed.record()).earned, 5);

// ---- hints off, saves round-trip, the quest is untouched -------------------------
const strict = () => Object.assign(world(), { exam: { ...world().exam, hints: "off" } });
const s2 = createGame(strict, { now });
s2.begin();
assert.equal(s2.run("hint 2")[0].cls, "err");
const back = createGame(world, { user: "student01", now, save: best.save() });
assert.ok(back.isSubmitted());
assert.equal(back.complete("sub").line, "submit ");
// Mastery: the tasks are tagged with Technology Foundations' Canvas objectives, two or more each.
{
  const ex = world({ user: "student01" }).exam;
  assert.deepEqual(ex.objectives.map((o) => o.id), ["terminal-fundamentals", "organize-your-digital-life"]);
  for (const o of ex.objectives) assert.ok(ex.tasks.filter((t) => (t.objectives || []).includes(o.id)).length >= 2, o.id);
  assert.ok(ex.tasks.every((t) => t.objectives && t.objectives.length), "every task shows an objective");
}
console.log("OK: exam scores 100 / 33.3 / 5 / 0 (copied), 12 variants each score 100, replay matches, rm and replacing ask first (old records and saves don't), removed files reported, time limit and submit lock work");
