# Exam mode

PacTerminus can run an exam instead of the quest. An exam is a world file whose tasks
are scored, not walked through. Today there is one: `foundations-final`,
the Technology Foundations final ("Last Issue": sort the Wolf Post's newsroom on print day).

## How an exam differs from the quest

- **Tasks, not steps.** `tasks` lists them; students do them in any order. Tasks say
  what to do, not which command to type.
- **Two kinds of task.** Some are checked by the final state of the files (a folder
  exists, the four stories ended up in `stories/` and nowhere else). Others are
  questions: `answer 7 tidepool` saves an answer, and answering again changes it.
  Answers are compared loosely (case, spaces, a trailing `/` or `.` don't matter).
- **Partial credit.** Moving three of four stories earns three quarters of the points.
- **Hints are counted.** `hint 3` gives a nudge and records it. The world file sets
  `hints: "off"` to turn them off, and `hintCost` to take points off per hint
  (Foundations: hints on, no cost; your grade sheet shows how many each student used).
  The first `hint 3` is the task's general nudge. Asking again gives a hint about the
  student's own work, from the task's `mine(h)`: what's still in the inbox, a copy left
  behind, a `stories` that's a file, a file that's gone, options not tried yet, folders
  not looked in. These only point at what the student could see with `ls` or `history`;
  they never say a task is done or an answer is right, and never name a variant's
  secrets (`test/hints.mjs` checks 40 variants). Every ask is counted.
- **Asking before removing** (`askBeforeRemoving: true` in the world's `exam`; Foundations
  has it on). `rm`, and an `mv` or `cp` that would replace a file, ask first: "rm: remove
  masthead.txt? There's no undo. To go ahead, type the same command again." The question
  is the same for every file, so it never hints which files are spam. Typing anything else
  in between cancels it. The setting is kept in each exam's save and record (`askFirst`),
  so an exam started before it, and the grader's replay of one, works as it was taken.
- **What was removed or replaced.** `grade.mjs --removed` (and `--detail`) lists every file
  each student removed or replaced, with the time and what they typed, including the
  spam they were asked to delete; `--csv` adds it as a column. Nothing can bring a file
  back during the exam; this is for forgiving a slip by hand.
- **Commands too fast to type.** Every grading run flags a record with 3 or more commands
  entered under 0.25 s after a different one (`⚠ … faster than typing`; `--csv` column
  `too_fast_commands`). Repeating a line with ↑ then Enter doesn't count. At the December
  2026 finals, students typing never came under 0.43 s; two records had dozens of commands
  under 0.05 s apart, most likely an AI tool driving the browser or a script. It's a reason
  to talk to the student, not proof.
- **No score on the student's screen.** The exam saves the log of what the student
  typed, their answers and hint counts. The teacher's grader replays that log in a
  fresh copy of the exam and scores the result, so a score can't be edited in a file.
- **`submit`** (typed twice) hands it in; after that nothing changes. `restart` is
  refused. With a time limit, the exam hands itself in when time runs out.
- **Saved as it goes.** Closing the window doesn't lose work; opening the exam again
  picks up where it was, and the clock keeps running from the first start.
- **An exam never unlocks anything** and never writes the quest's completion marker.

## Giving the exam

On a student machine (pacos package installed):

```sh
omaterminus --exam foundations-final               # no time limit
omaterminus --exam foundations-final --minutes 45  # hands itself in at 45 minutes
```

After every command the window writes the student's record to
`~/Documents/PacTerminus/foundations-final-<username>.json`. Collect those files
(students upload them to Canvas, or you copy them off the machines).

In a browser instead (for practice, or a machine without the package), open
`web/index.html?world=foundations-final&minutes=45`. After `submit`, a
**Save results file** button downloads the record. Browsers don't block dev tools
or page reloads, so use the desktop window for the real exam.

On students' own laptops, use the password-protected exam site instead: see
[exam-site.md](exam-site.md). Students there use an exam code, not their name.

In a browser, add `&user=<name>` to see that student's variant (handy for checking a
grade): `web/index.html?world=foundations-final&user=student07`.

## Grading

```sh
omaterminus-grade ~/Collected/*.json                      # one line per student
omaterminus-grade --detail ~/Collected/*.json             # every task, answer, hint
omaterminus-grade --removed ~/Collected/*.json            # files each student removed or replaced
omaterminus-grade --csv grades.csv ~/Collected/*.json     # for the gradebook
```

(From a checkout: `node tools/grade.mjs ...`.) Needs Node, and the answer keys: the
package doesn't ship them, so pass `--keys DIR` (or set `PACTERMINUS_KEYS`). In a
checkout the grader finds `keys/` itself. `--roster roster.csv` turns exam-site codes
back into names. `--detail` shows each
student's own expected answer next to anything they missed. A record is graded with
the username inside it, so renaming the file changes nothing; editing the username
inside it gives a different variant, and the answers stop matching. The summary marks anyone
who didn't submit, and records taken on an older version of the exam.

### Mastery levels

An exam can list its course's learning objectives and tag each task with the ones it
shows (see "Writing another exam"). Then `--detail` adds a suggested level for each
objective, the summary ends with a count of the class at each level, and
`--mastery levels.csv` writes them in OmaMastery's `mastery.csv` format
(`date,student,objective,level,evidence`). A level comes from the percent of that objective's
points the student earned, with OmaMastery's cutoffs: 100 Extending, 90 Proficient, 80
Developing, 70 Beginning, below that Not yet. `--levels ~/Classes/schedule.toml` uses
the cutoffs in that file's `[score_levels]` instead. The levels are suggestions, and the
grader never writes to the class's files. To get them into OmaMastery (and from there,
with OmaLocker's `send-levels`, into each student's Locker):

1. **Name students as the class does.** `mastery.csv` knows a student by their name in the
   class's `roster.toml`, so make the exam roster from it:
   `node tools/codes.mjs --exam foundations-final --class ~/Classes/<class> > ~/Exams/roster.csv`
   (a code for every student, named exactly as there).
2. **Grade with the class:** add `--class ~/Classes/<class> --mastery ~/Exams/levels.csv`.
   The rows use the exam's local date and OmaMastery's quoting, and the grader says whether
   every student and objective id matches the class; a student who doesn't is named by code.
3. **Review** `levels.csv`: change any level you disagree with, delete rows you don't want.
4. **Add them:** `node tools/mastery.mjs add ~/Exams/levels.csv --class ~/Classes/<class>`.
   Every row is checked first (name in `roster.toml`, objective in `plan.toml`, a real
   level, a date); if one is wrong nothing is added. Rows already there aren't added
   twice. It appends the way OmaMastery does (written beside the file and renamed,
   owner-only), so OmaMastery shows them at once.

## Practise before exam day

- `make test` plays a full-marks run, a run with common mistakes, and a timed run.
- Take the exam yourself in a browser private window, then grade your own file.
- Time a student or TA on it: nobody has measured how long it takes yet.

## Before using it for a real grade

- **Answers and the public repo.** Each student gets a variant chosen from their
  username: the password, the print deadline, the folder the glasses are in, the
  hidden note's name, and which story is misspelled. Copying a classmate's answers
  scores zero on those tasks (in 30 test names, 29 had a different combination). But
  the lists the variants are picked from are in this public repo and in
  `/usr/share/omaterminus/web/`, so a determined student who reads the code could work
  out their own variant. How tasks are scored is in `keys/`, which is no longer in git
  (it was in the 0.2.0 commits, so the Foundations key is still in this repo's history).
  For a high-stakes exam, keep exam worlds and keys in a private repo and install them
  only for the exam.
- **Records are plain JSON.** A student who knows the format could edit the log before
  handing it in. The command log makes that hard to fake well, but it isn't signed.
- **Untested in the pacos VM and on a Framework**, like the quest.

## Changes other repos need (not made here)

- **pacos:** decide how students open the exam (a launcher entry only on exam day, or a
  keybinding). The exam runs as its own app id, `org.pacificachristian.OmaTerminus.Exam`,
  so it opens even while the quest window is up.
- **omaclass:** Veyon's "start program" could open `omaterminus --exam ...` on every
  machine in the room at once, and collect `~/Documents/PacTerminus/*.json` afterwards.

## Writing another exam

Copy `web/exam-foundations.js`, change `id`, the map and the `exam.tasks`, add a
`<script>` line for it in `web/index.html`, and add it to the grader's file list
(`tools/grade.mjs`), the PKGBUILD, `EXAM_FILES` in `tools/build-site.mjs`, and `test/`. The world lists
each task as `{ id, points, kind: "question" | "files", text, hint, mine? }`; its key in
`keys/<exam>.js` registers `PacTerminusKeys[id] = (variant, consts) => ({ <task id>:
{ answer: [...] | (normalizedAnswer) => bool, expected } | { check: (g) => 0..1 } })`, where `g.find(id)` lists the paths of
the tracked file with that `id`, wherever the student moved it. Bump `version`
whenever you change the map or tasks.

For mastery levels, add `exam.objectives: [{ id, title }]`, using the objective ids
from the course's OmaMastery `plan.toml` (which come from its Canvas assignments), and
give each task `objectives: [<ids>]`. Every objective should have at least two tasks.
