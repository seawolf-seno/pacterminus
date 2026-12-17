// Hints about the student's own work (asking `hint <n>` a second time) in the Foundations
// final. They need no answer key. Checks that they react to what the student did, that
// they never give away a variant's secrets (password, deadline, where the glasses are),
// and that a finished task gets "check it yourself", never "done". Run: node test/hints.mjs
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const web = new URL("../web/", import.meta.url);
for (const f of ["engine.js", "exam-foundations.js"]) (0, eval)(readFileSync(new URL(f, web), "utf8"));
const { createGame } = globalThis.PacTerminus;
const world = globalThis.PacTerminusWorlds["foundations-final"];

const start = (user) => { const g = createGame(world, { user }); g.begin(); return g; };
const say = (g, line) => g.run(line).filter((e) => e.text != null).map((e) => e.text).join("\n");
const hint = (g, n) => say(g, `hint ${n}`);
const mine = (g, n) => { hint(g, n); return hint(g, n); }; // the second ask is about their work

// The first ask is the task's general hint and says a second ask looks at their work.
let g = start("hints-a");
const first = hint(g, 3);
assert.match(first, /Move one file at a time/);
assert.match(first, /Type hint 3 again for a hint about your own work/);
assert.match(hint(g, 3), /There's no ~\/stories folder yet/);
say(g, "mkdir stories");
assert.match(hint(g, 3), /4 story files are still in the inbox/);
assert.equal(g.record().hints["move-stories"], 3, "every ask is counted");

// The trap: moving a story to "stories" before the folder exists renames it.
g = start("hints-b");
assert.match(mine(g, 3), /There's no ~\/stories folder yet. Make it first/);
say(g, "mv inbox/story-retreat.txt stories");
for (const n of [2, 3, 6]) assert.match(mine(g, n), /Your ~\/stories is a file, not a folder/);

// Copies, strays, deleted keepers, a moved issue, grep without -i, ls -a then cat.
g = start("hints-c");
for (const l of ["mkdir stories", "cp inbox/story-retreat.txt stories", "mv inbox/photo-pier.jpg .",
  "rm masthead.txt", "rm masthead.txt", "mv issue-final.txt /seawolf-campus/print-shop", "ls -a ../archive",
  "grep deadline ../archive/style-guide.txt"]) say(g, l);
assert.match(mine(g, 3), /story-retreat.txt is in ~\/inbox\/ and ~\/stories\/: that's a copy/);
assert.match(mine(g, 5), /masthead.txt isn't anywhere in the files any more/);
assert.match(mine(g, 7), /cat opens them/);
assert.match(mine(g, 8), /grep -i/);
assert.match(mine(g, 9), /moved, not copied/);
for (const l of ["mv inbox/photo-concert.jpg photos", "mv inbox/photo-mud-pit.jpg photos"]) say(g, l);
assert.match(mine(g, 4), /photo-pier.jpg is in ~\//);

// Glasses: counts the term folders looked in (cd or ls), never says which has them.
g = start("hints-d");
say(g, "cd /wolf-post/archive/2024/fall"); say(g, "ls ../spring");
assert.match(mine(g, 10), /You've looked inside 2 of the archive's 6 term folders/);

// No hint, in any state along a full run, contains a variant's secrets or says "done".
const variant = (user) => world({ user }).variant;
const steps = (v) => {
  const f = world.storyFiles;
  return [
    "pwd", "answer 1 /wolf-post/newsroom", "mkdir stories",
    ...Object.entries(f).map(([id, s]) => (id === v.typo ? `mv inbox/${s.bad} stories/${s.good}` : `mv inbox/${s.good} stories`)),
    "mv inbox/photo-pier.jpg photos", "mv inbox/photo-concert.jpg photos", "mv inbox/photo-mud-pit.jpg photos",
    "rm inbox/spam-free-hoodies.txt", "rm inbox/spam-win-a-phone.txt", "rm inbox/spam-click-here.txt",
    "cp issue-final.txt /seawolf-campus/print-shop", "cd ../archive", "ls -a", `cat ${v.note}`,
    "grep -i deadline style-guide.txt", "cd 2023/spring", "cd ../fall", "cd ../../2024/spring", "cd ../fall",
    "cd ../../2025/spring", "cd ../fall",
  ];
};
let users = 0;
for (let i = 0; i < 40; i++) {
  const user = "hints-" + i, v = variant(user);
  const secrets = [v.password, v.deadline, v.glasses, v.note];
  g = start(user);
  for (const line of [null, ...steps(v)]) {
    if (line) say(g, line);
    if (line && line.startsWith("rm ")) say(g, line); // rm asks first: the same line again goes ahead
    for (let n = 1; n <= 10; n++) {
      const text = mine(g, n);
      // hint 10 lists the term folders not looked in yet, the glasses' among them; that it
      // never singles theirs out is checked below
      for (const secret of n === 10 ? secrets.filter((x) => x !== v.glasses) : secrets) assert.ok(!text.toLowerCase().includes(secret.toLowerCase()), `${user} after "${line}": hint ${n} gives away ${secret}:\n${text}`);
      assert.doesNotMatch(text, /\b(done|correct|right answer|well done|finished|complete)\b/i, `${user} hint ${n} says the task is done:\n${text}`);
    }
  }
  // At the end, every file task's hint is "check it yourself".
  for (const n of [2, 3, 4, 5, 6, 9]) assert.match(mine(g, n), /To check your work yourself/, `${user} hint ${n} at the end`);
  users++;
}
// Hint 10 is the same wherever the glasses are: it depends only on where the student looked.
const byGlasses = new Map();
for (let i = 0; byGlasses.size < 6 && i < 500; i++) {
  const user = "where-" + i, v = variant(user);
  if (byGlasses.has(v.glasses)) continue;
  g = start(user);
  for (const l of ["cd /wolf-post/archive/2024/fall", "ls ../spring", "ls /wolf-post/archive/2025"]) say(g, l);
  byGlasses.set(v.glasses, mine(g, 10));
}
assert.equal(byGlasses.size, 6);
assert.equal(new Set(byGlasses.values()).size, 1, "hint 10 changes with where the glasses are");

console.log(`OK: hints about the student's own work react to it; ${users} variants, no secrets given away, never "done"`);
