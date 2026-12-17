# Exam site (browser, behind a password)

The exams can also run in a browser, from a website on the school's Vercel team. A
student needs two things: the site password (the same for the class) and their own
**exam code** (different for each student). No names go to the site: the student is
known only by the code, and the code picks their variant of the exam.

Live at **https://pacterminus-exams.vercel.app** (Vercel project `pacterminus-exams` on
the school team, connected to this GitHub repo). Pushes to `main` deploy it; pushes to
other branches make previews, which only signed-in team members can open (Vercel
Authentication is on for previews only, so students meet just the exam password).
To change the password: Vercel → project → Settings → Environment Variables →
`EXAM_PASSWORD`, then redeploy.

## What's in it

- `site/`: the landing page (pick an exam, type a code) and `config.json`, which says
  which exams are open and for how many minutes.
- `middleware.js`: asks for the password on every request. The password lives in the
  Vercel project's `EXAM_PASSWORD` environment variable (marked sensitive). With no
  password set, the site says it isn't open yet.
- `tools/build-site.mjs`: Vercel runs it (`vercel.json`) to build `dist/`: the exam
  pages only. No quest, and no answer key: the build stops if a task carries its
  checks or answers, or if any line of `keys/` turns up in it.
- `api/results.js` (rules in `api/_results.js`, store in `api/_store.js`): takes a
  student's record when they hand in, for exams with `"collect": true`. See **Results**.
- `tools/serve-site.mjs`: runs the built site on this machine the way Vercel does (the same
  middleware, headers and `/api/results`, with records kept in memory), for tests and practice.
- `web/codes.js`, `tools/codes.mjs`: exam codes, like `KX4Q-XK22`. They use letters and
  digits that are hard to mix up; the last character is a check, so a mistyped code
  is refused before the exam starts.

## Before the exam

1. Give each exam a **prefix** in `site/config.json`: one letter from the code alphabet,
   different for every exam (`"prefix": "F"`). Its codes start with that letter, and the
   start page opens the exam the code is for, so a student can't start the wrong one (at
   the December 2026 finals, one did). The exam page also refuses a code for a different
   exam. An exam without a prefix is chosen from a list, as before.
2. Make codes, one per student, and fill in names. Keep this file on your own machine:
   it's the only place a code turns back into a name. Make new codes whenever you add or
   change a prefix: older codes don't start with it.
   ```sh
   node tools/codes.mjs 30 --exam foundations-final > ~/Exams/roster-foundations.csv
   ```
3. Open the exam in `site/config.json` (`"open": true`, `"minutes": 90`), commit and
   push; Vercel redeploys. Close it the same way afterwards.
4. Hand each student their code on paper. Put the password on the board when you start.

## During

Students open the site, enter the password, pick the exam and type their code. The
clock starts when the exam opens and comes from `config.json`; the address can't change
it. Work is kept in that browser, so reloading or closing the tab picks up where they
were, with the clock still running. When they `submit` (twice):

- **Exams with `"collect": true`:** the page sends their record to the site and says
  "Your teacher has your results." If it can't get through, it says so, keeps trying every
  15 seconds while the page is open (and again when it's reopened), and offers the
  **Save results file** button; only then do they upload the file to Canvas.
- **Other exams:** a **Save results file** button (`foundations-final-<CODE>.json`) to
  upload to Canvas.

## Results (straight to the teacher)

For an exam with `"collect": true` in `site/config.json`, handed-in records wait on the
site until the teacher collects them. Collect and grade in one step:

```sh
node tools/grade.mjs --collect foundations-final --keys ~/Exams/keys \
  --roster ~/Exams/roster-foundations.csv --detail --csv ~/Exams/grades-foundations.csv
```

This saves each record to `~/Collected/<exam>/<CODE>.json` (or `--into DIR`), the same file
the Save button makes, grades them with any files you also name (a Canvas upload from a
student whose send failed), lists the roster's codes with no record yet, then asks whether
to delete them from the site (`--delete` or `--keep` to skip the question). Run it as often
as you like during the exam: nothing is deleted unless you say so.
`node tools/results.mjs list <exam>` shows who has handed in; `node tools/results.mjs
clear <exam> <code>` lets one student hand in again (a retake).

- **The server keeps what was handed in, nothing else:** no score, no answer key, no
  names (records carry the code). The grader replays the log as it does with files.
- **First hand-in per code wins.** A different record for the same code is refused, so a
  classmate with the site password can't replace it; the student is told to save the file
  and tell you. The same record again (a retry) is fine.
- **Only open exams with `collect`,** and only codes with that exam's prefix and a right
  check character, are taken; records over 512 KB are refused (December's largest was 37 KB).
- **Records go by themselves 30 days** after an exam's first hand-in, collected or not.

Setting it up (once):

1. **A store.** Vercel → the project → Storage → add an Upstash Redis database from the
   Marketplace and connect it to `pacterminus-exams`. That sets `KV_REST_API_URL` and
   `KV_REST_API_TOKEN` (`UPSTASH_REDIS_REST_URL` and `_TOKEN` work too). Student records
   sit there until collected: check the school's data rules first.
2. **A teacher token.** A long random string (`openssl rand -hex 24`) as `TEACHER_TOKEN`, a
   sensitive environment variable on the project, and the same in `~/Exams/site.env` on your
   machine with the site's address:
   ```
   EXAM_SITE=https://pacterminus-exams.vercel.app
   TEACHER_TOKEN=...
   ```
   It reads and deletes records; the site password can't. Keep `site.env` out of every repo
   (`chmod 600`).
3. Redeploy, then `"collect": true` on the exam in `site/config.json`.

Preview deployments sit behind Vercel Authentication, which also stops `/api/results`
checking which exams are open (it reads the site's own `site-config.js`), so try collecting
on production with an exam open for a practice class, or locally with `tools/serve-site.mjs`.

## Grading

```sh
omaterminus-grade --keys ~/Exams/keys --roster ~/Exams/roster-foundations.csv --csv grades.csv *.json
```

(From a checkout, `node tools/grade.mjs --roster ... *.json`; it finds `keys/` itself.)
The roster puts names back on the grade sheet; a code that isn't in the roster shows
as `CODE (not in roster)`. The sheet also shows when each student started.

## What this does not protect against (say it plainly)

- **The site password is shared.** It keeps the site off the open internet; it doesn't
  say who is who. The code does that, and only as well as students keep codes to
  themselves.
- **A browser isn't locked down.** Students can open other tabs, other apps, an AI
  tool, and the browser's developer tools. The exam's world (including what the hidden
  note says) has to be in the page for the student to explore it, so a student who
  reads the JavaScript can find their own answers. The answer key isn't on the site,
  so they can't see which answers are right, but for Foundations that adds little.
  Proctor the room, or use the desktop window (`omaterminus --exam`) where pacos can
  lock things down.
- **Anyone with the site password can hand in for a code they know.** The first record for
  a code stays, so keep codes on paper and collect the slips. It isn't proctoring.
- **Results files are plain JSON**, as in [exam-mode.md](exam-mode.md): the grader
  replays the command log, so a score can't be edited in, but the log isn't signed.
- **Clearing the browser's site data restarts the exam** with a fresh clock. The new
  record's `startedAt` shows it; the grade sheet lists start times so you can spot it.
- **One browser.** Work doesn't follow a student to another computer.

## Answer keys

`keys/` is not in git (this repo is public). It holds how each exam is scored and its
answers, and stays on the teacher's machine. Tests that need it skip with a note when it
isn't there. Back it up somewhere private; for the Advanced exam, keep its world and key
in a private repo too.
