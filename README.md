# PacTerminus

An original command-line quest set at Pacifica Christian High School, Santa Monica.
The Pacifica Cup has gone missing before the All-School Retreat. Students find it
by moving around Main Campus (18th St) and Seawolf Campus (20th St) with real shell
commands: `ls`, `cd`, `pwd`, `cat`, `mv`, `cp`, `mkdir`, `rm`, `grep`, hidden files,
`~` and full paths. It takes about 15–20 minutes.

On pacos student machines it is the first thing a student sees. Finishing it unlocks
Canvas, Omawrite, Omacalc and Desmos.

Every room has an 8-bit style picture, drawn in code (`web/art.js`). Some change
with the story: the closet door is blocked until the boxes are gone, and the Cup
appears on Mr. Knight's desk when it's back.

## Exam mode

The same engine runs scored exams: `omaterminus --exam foundations-final [--minutes 45]`
for the Technology Foundations final, graded with `omaterminus-grade`. See
[docs/exam-mode.md](docs/exam-mode.md). The exams also run on a password-protected
website for students' own laptops: [docs/exam-site.md](docs/exam-site.md).

## Layout

- `web/`: the game. `engine.js` is a pretend file system and shell (no DOM),
  `world.js` holds the map and all story text, `ui.js` draws it. Works offline.
- `omaterminus.py`: locked-down GTK/WebKit window (no web access, no dev tools).
  When the game finishes it writes `~/.local/share/omaterminus/complete` and runs
  `hyprctl reload`.
- `web/art.js`: the room pictures. `make art` renders them all to `art-out/`.
- `web/exam-foundations.js`: the Technology Foundations final.
- `tools/grade.mjs`: the teacher's grader for exam records.
- `site/`, `middleware.js`, `vercel.json`, `tools/build-site.mjs`, `tools/codes.mjs`: the exam site.
- `keys/` (not in git): answer keys, on the teacher's machine only.
- `test/`: plays the quest through, takes the exam three ways, checks every picture and the exam site.

## Run

```sh
make test                  # play through in Node
python3 omaterminus.py     # desktop window (marker goes to your own ~/.local/share)
xdg-open web/index.html    # or just open it in a browser
make pkg                   # Arch package; pacos's `make repo` builds it too
```

## Change the story

Edit `web/world.js` (pictures: `web/art.js`). Bump `version` there when you change the map or steps, so
saved games restart cleanly. Then run `make test`.
