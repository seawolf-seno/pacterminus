# pacterminus

PacTerminus (package and app: `omaterminus`), an original command-line quest set at
Pacifica. Part of the school dev platform initiative (see `~/.claude/CLAUDE.md`).
Sibling of `omacanvas`/`omadesmos`; installed by `pacos` (Super+5). Fizzy: PacOS board, card #46.

- Original game in the genre. Don't copy MIT Terminus's world, rooms, characters or puzzles.
- All story text is in `web/world.js`; bump `version` on map/step changes. `make test` after.
- Room pictures are in `web/art.js`: original pixel art drawn in code, keyed by room path.
  Look at them with `make art`. A new quest room needs a picture (the test checks).
- Exams (`web/exam-*.js`, docs/exam-mode.md) never write the unlock marker. The student's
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
