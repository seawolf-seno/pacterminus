# pacterminus

PacTerminus (package and app: `omaterminus`), an original command-line quest set at
Pacifica. Part of the school dev platform initiative (see `~/.claude/CLAUDE.md`).
Sibling of `omacanvas`/`omadesmos`; installed by `pacos` (Super+5). Fizzy: PacOS board, card #46.

- Original game in the genre. Don't copy MIT Terminus's world, rooms, characters or puzzles.
- All story text is in `web/world.js`; bump `version` on map/step changes. `make test` after.
- Room pictures are in `web/art.js`: original pixel art drawn in code, keyed by room path.
  Look at them with `make art`. A new quest room needs a picture (the test checks).
- Exams (`web/exam-*.js`, docs/exam-mode.md) never write the unlock marker.
- Answer keys live in `keys/` (gitignored: this repo is public). Never commit them;
  the exam site build and the package must never include them.
- Exam site (docs/exam-site.md): Vercel, password in `EXAM_PASSWORD`, students known
  only by exam codes; the code-to-name roster stays on the teacher's machine. The student's
  record is a command log with no score; `tools/grade.mjs` replays it to grade.
- Real people: only public staff names from the school site (Mr. Knight) and Mr. Eno.
  Never students.
- Works offline: no fonts, scripts or anything else from the internet. The window blocks web requests.
- Unlock contract with pacos: `~/.local/share/omaterminus/complete` exists → student
  Hyprland config binds Super+1–4. pacos `bin/pacos-start` opens this at login until then.

## Status
- 0.1.0 (2026-11-01, pushed to github.com/seawolf-seno/pacterminus 2026-11-05): full playthrough passes in Node and in the desktop window on seno's
  machine (marker written, `hyprctl reload` called). Package builds.
- Not yet tested in the pacos VM as a student (gate + reload) or on a Framework.
- Content from the website mirror; the Drive "charter" couldn't be read (connector auth failed).
- 0.2.0 (2026-12-03, merged to main and pushed; artifacts, tracker milestone p3-11 and Fizzy #46 updated): room pictures for every quest room; exam mode,
  the Technology Foundations final (`--exam foundations-final`) and the grader. Tested in
  Node and in headless Chromium (the page, pictures, exam clock, hand-in); the window's
  record saving was tested without opening a window. Not yet taken by a student, not
  tested in the desktop window, the pacos VM or on a Framework. Exam answers are in this
  public repo (see docs/exam-mode.md). Advanced CS exam not started.
- Foundations exam v2 (2026-12-03): per-student variants from the username (password,
  deadline, glasses folder, note name, misspelled story); the grader rebuilds each
  student's variant. Tested in Node (12 variants score 100; copied answers score 0).
- Exam site (2026-12-03, branch `exam-site`): Foundations in a browser behind a password
  (Vercel middleware), exam codes instead of names, `--roster` and `--keys` in the
  grader, answer keys moved out of git (they're still in the 0.2.0 history). Tested in
  Node (codes, password gate, build has no key, roster grading) and with the built site
  in headless Chromium on a local server. Deployed 2026-12-03 to
  https://pacterminus-exams.vercel.app (Vercel project `pacterminus-exams`, school team,
  production from branch `exam-site` until it's merged): password gate, file list and a
  run from code to hand-in checked on the live site. Not yet taken by a student.
- Plus shell and Advanced final (2026-12-03, branch `advanced-shell`): worlds with
  `shell: "plus"` get pipes, redirection, globs, sort/uniq/cut/find and more; other worlds
  unchanged. The Advanced CS final ("Night Shift": students audit an AI agent's overnight
  work, with their own AI) and its key live in the private repo
  `seawolf-seno/pacterminus-advanced`, which includes this one as a submodule; the exam site
  now builds from there (`PACTERMINUS_EXTRA`). Tested in Node (40 variants; careful run 100,
  trusting the agent at most 20) and played in headless Chromium. Production deploy is from
  the private repo; teacher preview has both exams. Not yet taken by a student or timed.
- Exam site Git link (2026-12-07): Vercel's Git link now points at the private repo
  (seno switched it). A push to its `main` deploys production (first one READY: password
  gate, Foundations only, Advanced not served, keys not served, all checked on the live
  site); `teacher-preview` pushes make previews; pushes here deploy nothing.
- Mastery levels (2026-12-07): exams can tag tasks with their course's Canvas objectives
  (OmaMastery `plan.toml` ids); the grader suggests a level per objective with OmaMastery's
  cutoffs (`--levels ~/Classes/schedule.toml`) and writes `mastery.csv`-format rows
  (`--mastery`), never the gradebook itself. Foundations: Terminal Fundamentals and Organize
  Your Digital Life. Advanced v2 (private repo): 9 objectives, 17 tasks. Both finals played
  in headless Chromium from code to hand-in and graded 100 (Foundations on the live site,
  Advanced from a local build). Not yet taken by a student or timed.
- Hints about the student's own work and an `ls` fix (2026-12-17, branch `ls-empty-folder`,
  not pushed: held until both finals close, so no class gets different help mid-finals).
  `ls` in an emptied folder now says `(empty)` instead of "some names may be hidden", which
  students took to mean their files had vanished. In Foundations, a second `hint <n>`
  looks at the student's work (see docs/exam-mode.md); the engine remembers folders looked
  in. Exam `version` not bumped: map, tasks and scoring are unchanged, so in-progress saves
  and the day's results files still load and grade. Tested in Node (`test/hints.mjs`: 40
  variants, no secrets, never "done"; Foundations scoring and replay unchanged; an older
  save still loads). Not yet tried in a browser or by a student.
  Same branch: exams with `askBeforeRemoving` (Foundations) ask before `rm` and before an
  `mv`/`cp` that replaces a file (type the same line again to go ahead; same question for
  every file). Kept per exam in the save and record, so earlier exams and records replay
  unchanged. `grade.mjs --removed` lists each student's removed and replaced files with
  times and commands. Tested in Node (asking, cancelling, old records and saves, the
  report); not in a browser or by a student. No undo, by choice.
  Same branch: exam codes can carry an exam's prefix (`"prefix": "A"` in site/config.json;
  `tools/codes.mjs N --exam <id>`), and the start page opens the exam the code is for (no
  list), so nobody starts the wrong exam; the exam page refuses a code for another exam.
  The grader flags records with commands entered faster than typing (3+ under 0.25 s after
  a different one). Tested in Node and in headless Chromium on a local build (start page,
  wrong-exam refusal, rm asking with ↑ Enter, hints, `(empty)`, a reload keeps asking).
- December finals given (2026-12-17) on the exam site: the Technology Foundations final
  (8 students) and the Advanced final v2 (6 students), the first time students took
  PacTerminus exams. Results came in as files uploaded to Canvas and were graded with
  `tools/grade.mjs`. What students ran into led to the changes above, now on main and live:
  `(empty)` for emptied folders, hints about their own work, asking before rm, the
  removed-files report, exam-by-code, the too-fast flag. Both exams closed afterwards.
  Still not tested in the desktop window, the pacos VM or on a Framework.
- Results straight to the teacher (2026-12-17, merged to main and deployed; off until set up): exams
  with `"collect": true` send the record to `/api/results` on hand-in (Vercel Function;
  first record per code wins; no score, key or name on the server; reading and clearing
  need `TEACHER_TOKEN`), and `grade.mjs --collect <exam>` downloads, grades, lists missing
  codes and offers to delete. The Save button stays as the backup. Tested in Node
  (`test/results.mjs`: the rules, the middleware's teacher token, the Redis REST calls against
  a stand-in, hand-in to `--collect` over HTTP on `tools/serve-site.mjs`) and in headless
  Chromium on that local server (sends with the browser's cached password; site down: the
  exam goes on, the page says so, retries and gets through). Live site checked: every page and
  /api/results still need the password or token, the page may reach only its own site. Not on: needs an Upstash
  store linked to the project and `TEACHER_TOKEN`, after a check of the school's data rules.
  Never run against real Upstash. Live progress (goal 2 of the plan) not built.
- Mastery rows match OmaMastery (2026-12-17): `codes.mjs --class ~/Classes/<class>` names codes
  as the class's `roster.toml`; `grade.mjs --class` checks the `--mastery` rows' names and
  objective ids against the class and dates them by the exam's local day (was UTC);
  `tools/mastery.mjs add` checks every reviewed row, then appends to the class's `mastery.csv`
  as OmaMastery does (header, written beside and renamed, owner-only, no repeats). OmaLocker's
  `send-levels` takes it from there. Tested in Node on a fictional class (`test/mastery.mjs`);
  not yet on a real class folder or read back by the OmaMastery app.
