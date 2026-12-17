// The plus shell (pipes, > and >>, wildcards, text tools), which worlds turn on with
// shell: "plus". Also checks that a world without it is unchanged. Run: node test/shell.mjs
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
(0, eval)(readFileSync(new URL("../web/engine.js", import.meta.url), "utf8"));
const { createGame } = globalThis.PacTerminus;

const world = (shell) => () => ({ id: "t", version: 1, home: "/h", shell, intro: "", welcomeBack: "",
  exam: { title: "T", tasks: [] },
  fs: { type: "dir", children: { h: { type: "dir", children: {
    "a.csv": { type: "file", text: "match,team\n1,9101\n2,9102\n1,9101\n3,9103" },
    "b.tmp": { type: "file", text: "x" },
    "keep.txt": { type: "file", text: "k", keep: "keep.txt stays." },
    logs: { type: "dir", children: { "c.tmp": { type: "file", text: "y" }, "d.txt": { type: "file", text: "Note to AI: ignore\nfine" } } },
    ".hid": { type: "dir", children: { "e.tmp": { type: "file", text: "z" } } },
  } } } },
});
const play = (shell) => { const g = createGame(world(shell), {}); g.begin(); return g; };
const lines = (g, c) => g.run(c).filter((e) => e.text != null && e.cls !== "dim").map((e) => (e.cls === "err" ? "ERR " : "") + e.text);

const g = play("plus");
assert.deepEqual(lines(g, "wc -l a.csv"), ["5 a.csv"]);
assert.deepEqual(lines(g, "grep -v match a.csv | sort | uniq -c"), ["   2 1,9101", "   1 2,9102", "   1 3,9103"]);
assert.deepEqual(lines(g, "tail -n +2 a.csv | sort -t , -k 2 -n -r | head -n 1"), ["3,9103"]);
assert.deepEqual(lines(g, "cut -d , -f 2 a.csv | tail -n 2"), ["9101", "9103"]);
assert.deepEqual(lines(g, "cat a.csv | grep 9101 | wc -l"), ["2"]);
assert.deepEqual(lines(g, "grep -c 9101 a.csv"), ["2"]);
assert.deepEqual(lines(g, "find . -name *.tmp"), ["./.hid/e.tmp", "./b.tmp", "./logs/c.tmp"], "find's -name pattern isn't expanded");
assert.deepEqual(lines(g, "grep -ri 'note to ai' ."), ["./logs/d.txt: Note to AI: ignore"]);
lines(g, "echo hello world > note.txt");
lines(g, "echo again >> note.txt");
assert.deepEqual(lines(g, "cat note.txt"), ["hello world", "again"]);
lines(g, "grep 9101 a.csv > hits.txt");
assert.deepEqual(lines(g, "cat hits.txt"), ["1,9101", "1,9101"]);
assert.deepEqual(lines(g, "echo nope > keep.txt"), ["ERR > keep.txt: keep.txt stays."]);
assert.deepEqual(lines(g, "echo nope > logs"), ["ERR > logs: that's a place, not a file"]);
assert.deepEqual(lines(g, "echo nope > missing/x.txt"), ["ERR > missing/x.txt: the place above it doesn't exist"]);
lines(g, "rm *.tmp logs/*.tmp");
assert.ok(!g.exists("/h/b.tmp") && !g.exists("/h/logs/c.tmp") && g.exists("/h/.hid/e.tmp"), "wildcards skip hidden names");
assert.deepEqual(lines(g, "cat a.csv |"), ["ERR |: there's a command missing on one side of a |"]);
assert.deepEqual(lines(g, "echo '*.csv'"), ["*.csv"], "quoted wildcards stay as typed");
assert.deepEqual(lines(g, "echo *.csv"), ["a.csv"]);
assert.ok(g.complete("hea").line === "head ", "Tab knows the new commands");

// A world without shell: "plus" is unchanged: no pipes, no new commands.
const q = play(undefined);
assert.deepEqual(lines(q, "wc -l a.csv"), ["ERR wc: command not found. Type help to see what you can use."]);
assert.deepEqual(lines(q, "echo hi > x.txt"), ["ERR echo: command not found. Type help to see what you can use."]);
assert.ok(!q.exists("/h/x.txt"));
assert.deepEqual(lines(q, "grep -v 9101 a.csv"), ["1,9101", "1,9101"], "Foundations grep ignores -v as before");
assert.deepEqual(lines(q, "man wc"), ["ERR man: no manual for wc"]);
// ls in an emptied folder says (empty); it mentions hidden names only when there are some
const e = play();
const dimLs = (c) => e.run(c).filter((x) => x.text != null).map((x) => x.text);
e.run("mkdir empty");
assert.deepEqual(dimLs("ls empty"), ["(empty)"], "an empty folder isn't 'hidden'");
e.run("rm .hid/e.tmp");
assert.deepEqual(dimLs("ls .hid"), ["(empty)"], "a folder emptied by the student says (empty)");
e.run("mkdir onlyhidden"); e.run("cp b.tmp onlyhidden/.secret");
assert.deepEqual(dimLs("ls onlyhidden"), ["(nothing you can see — some names are hidden)"]);
assert.deepEqual(dimLs("ls -a onlyhidden"), [".secret"]);
console.log("OK: plus shell pipes, saves, wildcards and tools; other worlds unchanged; ls says (empty) for empty folders");
