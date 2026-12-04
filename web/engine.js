// PacTerminus engine: a tiny pretend file system and shell. No DOM here, so the
// whole game can be played from a test (test/playthrough.mjs).
(function (root) {
  "use strict";

  const COMMANDS = ["ls", "cd", "pwd", "cat", "mv", "cp", "rm", "mkdir", "grep",
    "help", "hint", "man", "clear", "whoami", "history", "restart"];
  const EXAM_COMMANDS = ["tasks", "answer", "submit", "time"];
  const SHELL = ["ls", "cd", "pwd", "cat", "mv", "cp", "rm", "mkdir", "grep"];

  const MANUAL = {
    ls: "ls [-a] [place]  List what's here. -a also shows hidden names (they start with a dot).",
    cd: "cd <place>  Move. cd .. goes up one level, cd ~ goes home, cd / goes to the top.",
    pwd: "pwd  Print where you are (your working directory).",
    cat: "cat <file>  Show what a file says.",
    mv: "mv <from> <to>  Move a file into a folder, or rename it.",
    cp: "cp <from> <to>  Copy a file. The original stays where it is.",
    rm: "rm <file>  Remove a file. There is no trash can and no undo.",
    mkdir: "mkdir <name>  Make a new folder.",
    grep: "grep [-i] <word> <file>  Show only the lines that contain <word>. -i ignores upper/lower case.",
    help: "help  List the commands.",
    hint: "hint  Get a nudge on your current goal.",
    man: "man <command>  Show how a command works.",
    clear: "clear  Clear the screen.",
    whoami: "whoami  Print your name.",
    history: "history  Show the commands you've typed.",
    restart: "restart  Start the game over from the beginning.",
    tasks: "tasks  List the exam tasks and the answers you've saved.",
    answer: "answer <task number> <your answer>  Save an answer. Answer again to change it.",
    submit: "submit  Hand in your exam. You can't change anything after.",
    time: "time  Show how long you've been working (and how long is left).",
  };

  // Answers are compared loosely: case, spaces, quotes and a trailing / or . don't matter.
  const normalize = (a) => String(a).trim().toLowerCase().replace(/^["']|["']$/g, "")
    .replace(/\s+/g, " ").replace(/[.]$/, "").replace(/(.)\/$/, "$1");
  const minutes = (ms) => {
    const m = Math.max(0, Math.floor(ms / 1000));
    return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
  };

  const clone = (x) => JSON.parse(JSON.stringify(x));

  function createGame(makeWorld, opts = {}) {
    const user = opts.user || "seawolf";
    const world = makeWorld({ user }); // an exam picks this student's variant from the name
    const now = opts.now || (() => Date.now());
    const exam = world.exam || null;
    const limit = exam && (opts.minutes || exam.minutes) ? (opts.minutes || exam.minutes) * 60000 : null;
    let s = opts.save && opts.save.version === world.version &&
      (opts.save.world || "quest") === world.id ? opts.save : fresh(); // 0.1.0 saves have no world: they're quest saves
    let out = [];
    let confirmRestart = false, confirmSubmit = false;

    function fresh() {
      return { world: world.id, version: world.version, fs: clone(world.fs), cwd: world.home, step: 0,
        complete: false, history: [], started: false,
        // exam only: every command with its time, saved answers, hints asked for
        log: [], answers: {}, hints: {}, startedAt: null, submittedAt: null };
    }

    // ---- paths -----------------------------------------------------------------
    function parts(path) {
      let p = path;
      if (p === "~" || p.startsWith("~/")) p = world.home + p.slice(1);
      const start = p.startsWith("/") ? [] : s.cwd.split("/").filter(Boolean);
      for (const seg of p.split("/")) {
        if (!seg || seg === ".") continue;
        if (seg === "..") start.pop();
        else start.push(seg);
      }
      return start;
    }
    const abs = (path) => "/" + parts(path).join("/");
    function get(path) {
      let node = s.fs;
      for (const seg of parts(path)) {
        if (!node || node.type !== "dir" || !node.children[seg]) return null;
        node = node.children[seg];
      }
      return node;
    }
    function parentOf(path) {
      const p = parts(path);
      const name = p.pop();
      return { dir: get("/" + p.join("/")), name, path: "/" + p.join("/") };
    }
    const pretty = (path) => (path === world.home || path.startsWith(world.home + "/"))
      ? "~" + path.slice(world.home.length) : path;
    const exists = (path) => !!get(path);

    // ---- output ----------------------------------------------------------------
    const say = (text, cls) => { for (const line of String(text).split("\n")) out.push({ text: line, cls }); };
    const err = (text) => say(text, "err");

    // ---- commands --------------------------------------------------------------
    const cmds = {
      ls(args) {
        const all = args.includes("-a");
        const target = args.find((a) => !a.startsWith("-")) || ".";
        const node = get(target);
        if (!node) return err(`ls: ${target}: nothing here by that name`), false;
        if (node.type === "file") return say(target), true;
        const names = Object.keys(node.children).filter((n) => all || !n.startsWith(".")).sort();
        if (!names.length) say(all ? "(empty)" : "(nothing you can see — some names may be hidden)", "dim");
        for (const n of names) say(node.children[n].type === "dir" ? n + "/" : n, node.children[n].type === "dir" ? "dir" : "file");
        return true;
      },
      cd(args) {
        const target = args[0] || "~";
        const node = get(target);
        if (!node) return err(`cd: ${target}: no place by that name. Try ls to see where you can go.`), false;
        if (node.type !== "dir") return err(`cd: ${target}: that's a file, not a place. Try cat ${target}`), false;
        if (node.locked) return err(node.locked), false;
        s.cwd = abs(target);
        out.push({ room: s.cwd });
        if (node.desc) say(node.desc, "desc");
        return true;
      },
      pwd() { say(s.cwd); return true; },
      cat(args) {
        if (!args.length) return err("cat: which file? Example: cat welcome.txt"), false;
        let ok = true;
        for (const a of args) {
          const node = get(a);
          if (!node) { err(`cat: ${a}: no such file`); ok = false; }
          else if (node.type === "dir") { err(`cat: ${a}: that's a place. Try cd ${a}`); ok = false; }
          else say(node.text, "text");
        }
        return ok;
      },
      mv(args) { return moveOrCopy("mv", args, true); },
      cp(args) { return moveOrCopy("cp", args, false); },
      rm(args) {
        const recursive = args.some((a) => /^-[a-z]*r/.test(a));
        const files = args.filter((a) => !a.startsWith("-"));
        if (!files.length) return err("rm: which file? Example: rm junk.txt"), false;
        let ok = true;
        for (const a of files) {
          const node = get(a);
          const { dir, name } = parentOf(a);
          if (!node) { err(`rm: ${a}: no such file`); ok = false; continue; }
          if (node.fixed || node.keep) { err(`rm: ${a}: ${node.keep || "that's part of Pacifica. Leave it be."}`); ok = false; continue; }
          if (node.type === "dir" && !recursive) { err(`rm: ${a}: is a folder (rm only removes files)`); ok = false; continue; }
          if (node.type === "dir" && hasFixed(node)) { err(`rm: ${a}: let's not demolish the campus.`); ok = false; continue; }
          delete dir.children[name];
        }
        return ok;
      },
      mkdir(args) {
        const names = args.filter((a) => !a.startsWith("-"));
        if (!names.length) return err("mkdir: what should the new folder be called?"), false;
        let ok = true;
        for (const a of names) {
          const { dir, name } = parentOf(a);
          if (!dir || dir.type !== "dir") { err(`mkdir: ${a}: the place above it doesn't exist`); ok = false; }
          else if (dir.children[name]) { err(`mkdir: ${a}: already exists`); ok = false; }
          else if (!validName(name)) { err(`mkdir: ${a}: use letters, numbers, dashes or dots`); ok = false; }
          else dir.children[name] = { type: "dir", children: {} };
        }
        return ok;
      },
      grep(args) {
        const flags = args.filter((a) => a.startsWith("-"));
        const rest = args.filter((a) => !a.startsWith("-"));
        if (rest.length < 2) return err("grep: try grep <word> <file>"), false;
        const [pattern, ...files] = rest;
        const ci = flags.includes("-i");
        const want = ci ? pattern.toLowerCase() : pattern;
        let found = false;
        for (const f of files) {
          const node = get(f);
          if (!node || node.type !== "file") { err(`grep: ${f}: no such file`); continue; }
          for (const line of node.text.split("\n")) {
            if ((ci ? line.toLowerCase() : line).includes(want)) {
              out.push({ text: (files.length > 1 ? f + ": " : "") + line, cls: "text", mark: pattern, ci });
              found = true;
            }
          }
        }
        if (!found) say(`(no lines contain "${pattern}"${ci ? "" : " — grep cares about upper/lower case"})`, "dim");
        return found;
      },
      help() {
        say("Commands you can use:", "dim");
        for (const c of SHELL) say("  " + MANUAL[c]);
        if (exam) {
          say("Exam commands:", "dim");
          for (const c of EXAM_COMMANDS) say("  " + MANUAL[c]);
          say(`Also: ${exam.hints === "off" ? "" : "hint <task number>, "}man <command>, clear, history, whoami. Tab finishes names; ↑ repeats commands.`, "dim");
          return true;
        }
        say("Also: hint, man <command>, clear, history, whoami. Tab finishes names; ↑ repeats commands.", "dim");
        return true;
      },
      hint(args) {
        if (exam) return examHint(args);
        const step = currentStep();
        say(step ? step.hint || step.goal : "You've finished! Explore as much as you like.", "hint");
        return true;
      },
      man(args) {
        if (!args[0]) return err("man: which command? Example: man ls"), false;
        if (!MANUAL[args[0]]) return err(`man: no manual for ${args[0]}`), false;
        say(MANUAL[args[0]]);
        return true;
      },
      clear() { out.push({ clear: true }); return true; },
      whoami() { say(user); return true; },
      history() { s.history.forEach((h, i) => say(`${String(i + 1).padStart(4)}  ${h}`)); return true; },
      restart() {
        if (exam) return err("restart: not during an exam. Your work so far is kept."), false;
        if (!confirmRestart) {
          confirmRestart = true;
          say("This starts the whole game over. Type restart again to confirm.", "hint");
          return true;
        }
        const wasComplete = s.complete;
        s = fresh();
        s.complete = wasComplete;
        out.push({ clear: true });
        intro();
        return true;
      },
    };

    // ---- exam commands (only when the world has an exam) ---------------------------
    const examCmds = {
      tasks() {
        say(`${exam.title}: ${exam.tasks.length} tasks, do them in any order. Points are in [brackets].`, "dim");
        exam.tasks.forEach((t, i) => {
          say(`${String(i + 1).padStart(2)}. [${t.points}] ${t.text}`, "task");
          if (isQuestion(t)) say(s.answers[t.id] != null ? `      your answer: ${s.answers[t.id]}` : `      (answer with: answer ${i + 1} ...)`, "dim");
        });
        say("When you're finished, type submit.", "dim");
        return true;
      },
      answer(args) {
        const n = parseInt(args[0], 10);
        const task = exam.tasks[n - 1];
        if (!task) return err(`answer: which task? Example: answer 1 /some/path  (tasks lists them)`), false;
        if (!isQuestion(task)) return err(`answer: task ${n} isn't a question; it's checked by what you do to the files.`), false;
        const text = args.slice(1).join(" ").trim();
        if (!text) return err(`answer: what's your answer? Example: answer ${n} something`), false;
        s.answers[task.id] = text;
        say(`Saved your answer to task ${n}: ${text}`, "ok");
        return true;
      },
      submit() {
        if (!confirmSubmit) {
          confirmSubmit = true;
          const open = exam.tasks.filter((t) => isQuestion(t) && s.answers[t.id] == null).map((t) => exam.tasks.indexOf(t) + 1);
          if (open.length) say(`You haven't answered question${open.length > 1 ? "s" : ""} ${open.join(", ")} yet.`, "hint");
          say("Hand in your exam for good? You can't change anything after. Type submit again to confirm.", "hint");
          return true;
        }
        submit("submitted");
        return true;
      },
      time() {
        say(`Time spent: ${minutes(elapsed())}` + (limit ? `   Time left: ${minutes(timeLeft())}` : ""));
        return true;
      },
    };

    function examHint(args) {
      if (exam.hints === "off") return err("hint: hints are off for this exam."), false;
      const n = parseInt(args[0], 10);
      const task = exam.tasks[n - 1];
      if (!task) return err("hint: which task? Example: hint 3  (each hint is noted for your teacher)"), false;
      s.hints[task.id] = (s.hints[task.id] || 0) + 1;
      say(task.hint || "No hint for this one. Read the task again slowly.", "hint");
      say("(Hint noted for your teacher.)", "dim");
      return true;
    }

    // A question is answered with `answer`; other tasks are judged by the files.
    const isQuestion = (t) => t.kind === "question" || (!t.kind && !!t.answer);

    const elapsed = () => (s.startedAt ? (s.submittedAt || now()) - s.startedAt : 0);
    const timeLeft = () => (limit ? limit - elapsed() : Infinity);

    function submit(how) {
      if (s.submittedAt) return;
      s.submittedAt = now();
      s.submittedHow = how;
      s.complete = true;
      say(how === "time" ? "\n━━ Time's up ━━\nYour exam was handed in automatically." : "\n━━ Submitted ━━", "chapter");
      say(exam.ending || "Your exam is handed in. Nice work.", "story");
      out.push({ submitted: true });
    }

    // Score every task against the current files and saved answers. The student's window
    // never shows this; the teacher's grader replays the log and calls it.
    function score() {
      let keyMissing = false;
      const tasks = exam.tasks.map((t, i) => {
        let frac = 0;
        if (!t.answer && !t.check) keyMissing = true;
        else if (isQuestion(t)) {
          const given = s.answers[t.id];
          const ok = typeof t.answer === "function" ? (a) => t.answer(normalize(a)) : (a) => t.answer.map(normalize).includes(normalize(a));
          frac = given != null && ok(given) ? 1 : 0;
        } else {
          try { frac = Number(t.check(api)) || 0; } catch (e) { frac = 0; }
        }
        frac = Math.max(0, Math.min(1, frac));
        const hints = s.hints[t.id] || 0;
        const earned = Math.max(0, Math.round((t.points * frac - hints * (exam.hintCost || 0)) * 10) / 10);
        return { n: i + 1, id: t.id, text: t.text, points: t.points, earned, answer: s.answers[t.id], expected: t.expected, question: isQuestion(t), hints };
      });
      const total = tasks.reduce((a, t) => a + t.points, 0);
      const earned = Math.round(tasks.reduce((a, t) => a + t.earned, 0) * 10) / 10;
      return { earned, total, tasks, keyMissing };
    }

    // What the exam hands in: the log of commands, not a score. Grading replays it.
    function record() {
      return { kind: "pacterminus-exam", format: 1, world: world.id, worldVersion: world.version, user,
        minutes: limit ? limit / 60000 : null, startedAt: s.startedAt, submittedAt: s.submittedAt,
        submittedHow: s.submittedHow || null, lastAt: s.log.length ? s.log[s.log.length - 1].t : s.startedAt,
        answers: clone(s.answers), hints: clone(s.hints), log: clone(s.log) };
    }

    function hasFixed(node) {
      if (node.fixed) return true;
      return node.type === "dir" && Object.values(node.children).some(hasFixed);
    }
    const validName = (n) => /^[A-Za-z0-9._-]+$/.test(n) && n !== "." && n !== "..";

    function moveOrCopy(name, args, move) {
      const paths = args.filter((a) => !a.startsWith("-"));
      if (paths.length !== 2) return err(`${name}: try ${name} <from> <to>`), false;
      const [from, to] = paths;
      const node = get(from);
      if (!node) return err(`${name}: ${from}: no such file`), false;
      if (node.type === "dir") return err(`${name}: ${from}: is a place. Here you can only ${move ? "move" : "copy"} files.`), false;
      if (move && node.fixed) return err(`${name}: ${from}: ${node.fixed === true ? "it's fixed in place." : node.fixed}`), false;
      const src = parentOf(from);
      let dest = get(to);
      let destDir, destName;
      if (dest && dest.type === "dir") { destDir = dest; destName = src.name; }
      else {
        const p = parentOf(to);
        if (!p.dir || p.dir.type !== "dir") return err(`${name}: ${to}: no place by that name`), false;
        destDir = p.dir; destName = p.name;
        if (!validName(destName)) return err(`${name}: ${to}: use letters, numbers, dashes or dots`), false;
      }
      if (destDir.locked) return err(destDir.locked), false;
      const existing = destDir.children[destName];
      if (existing === node) return err(`${name}: ${from} is already there`), false;
      if (existing && (existing.fixed || existing.keep)) return err(`${name}: ${to}: something important already has that name`), false;
      const copy = move ? node : clone(node);
      if (!move) { delete copy.fixed; }
      if (move) delete src.dir.children[src.name];
      destDir.children[destName] = copy;
      return true;
    }

    // ---- story -----------------------------------------------------------------
    const currentStep = () => world.steps[s.step];
    function find(id) {
      const found = [];
      (function walk(node, path) {
        if (node.id === id) found.push(path || "/");
        if (node.type === "dir") for (const [n, c] of Object.entries(node.children)) walk(c, path + "/" + n);
      })(s.fs, "");
      return found;
    }
    const api = { get, exists, abs, find, home: world.home, cwd: () => s.cwd };

    function startStep() {
      const step = currentStep();
      if (!step) return;
      if (step.chapter) say(`\n━━ ${step.chapter} ━━`, "chapter");
      if (step.onStart) step.onStart(s.fs, api);
      say("Goal: " + step.goal, "goal");
    }

    function checkProgress(ev) {
      let step = currentStep();
      while (step && step.check(ev, api)) {
        if (step.done) say(step.done, "story");
        if (step.onDone) step.onDone(s.fs, api);
        s.step++;
        step = currentStep();
        if (step) startStep();
        else finish();
        ev = { cmd: null }; // a new step only counts commands typed after it starts
      }
    }

    function finish() {
      s.complete = true;
      say(world.ending, "story");
      out.push({ complete: true });
    }

    function intro() {
      out.push({ room: s.cwd });
      say(world.intro, "story");
      s.started = true;
      if (exam) {
        s.startedAt = now();
        examCmds.tasks();
        return;
      }
      startStep();
    }

    // ---- public ----------------------------------------------------------------
    function run(line) {
      out = [];
      const text = line.trim();
      if (exam && s.submittedAt) {
        if (text) say("Your exam is handed in. You can close this window.", "hint");
        return out;
      }
      if (exam && timeLeft() <= 0) { submit("time"); return out; }
      if (text) s.history.push(text);
      if (s.history.length > 200) s.history.shift();
      if (exam && text) {
        s.log.push({ t: now(), line: text });
        if (s.log.length > 5000) s.log.shift();
      }
      const [cmd, ...args] = tokenize(text);
      if (!cmd) return out;
      if (cmd !== "restart") confirmRestart = false;
      if (cmd !== "submit") confirmSubmit = false;
      let ok = false;
      if (cmds[cmd]) ok = cmds[cmd](args) !== false;
      else if (exam && examCmds[cmd]) ok = examCmds[cmd](args) !== false;
      else if (cmd === "sudo") err("Nice try. Seawolves earn their privileges here. 🐺");
      else if (cmd === "exit" || cmd === "logout") say(exam ? "Type submit to hand in your exam." : "Finish the quest first — then the rest of your computer unlocks.", "hint");
      else err(`${cmd}: command not found. Type help to see what you can use.`);
      if (!exam && (!s.complete || currentStep())) checkProgress({ cmd, args, ok, cwd: s.cwd });
      return out;
    }

    function tokenize(t) {
      return (t.match(/"[^"]*"|'[^']*'|\S+/g) || []).map((x) => x.replace(/^["']|["']$/g, ""));
    }

    function complete(line) {
      const toks = line.split(/\s+/);
      const last = toks[toks.length - 1];
      let options;
      if (toks.length === 1) options = COMMANDS.concat(exam ? EXAM_COMMANDS : []).filter((c) => c.startsWith(last));
      else {
        const slash = last.lastIndexOf("/");
        const base = slash >= 0 ? last.slice(0, slash + 1) : "";
        const partial = last.slice(slash + 1);
        const dir = get(base || ".");
        if (!dir || dir.type !== "dir") return { line, options: [] };
        options = Object.keys(dir.children)
          .filter((n) => n.startsWith(partial) && (partial.startsWith(".") || !n.startsWith(".")))
          .map((n) => base + n + (dir.children[n].type === "dir" ? "/" : ""));
      }
      if (options.length === 1) {
        toks[toks.length - 1] = options[0];
        const done = toks.join(" ");
        return { line: options[0].endsWith("/") ? done : done + " ", options: [] };
      }
      // Extend to the longest shared prefix.
      let prefix = options[0] || last;
      for (const o of options) while (!o.startsWith(prefix)) prefix = prefix.slice(0, -1);
      if (prefix.length > last.length) { toks[toks.length - 1] = prefix; return { line: toks.join(" "), options: [] }; }
      return { line, options };
    }

    function begin() {
      out = [];
      if (!s.started) intro();
      else {
        out.push({ room: s.cwd });
        say(world.welcomeBack, "story");
        const step = currentStep();
        if (exam) say(s.submittedAt ? "Your exam is handed in." : "Your work is just as you left it. Type tasks to see the list.", "goal");
        else if (step) say("Goal: " + step.goal, "goal");
      }
      return out;
    }

    return {
      begin, run, complete,
      prompt: () => `${user}@pacifica:${pretty(s.cwd)}$`,
      goal: () => (exam ? exam.reminder || "Type tasks to see your tasks. answer <n> <text> saves an answer. submit hands it in."
        : currentStep() ? currentStep().goal : "Quest complete! Explore as you like."),
      chapter: () => { for (let i = s.step; i >= 0; i--) if (world.steps[i] && world.steps[i].chapter) return world.steps[i].chapter; return "Free roam"; },
      progress: () => ({ step: s.step, total: world.steps.length }),
      isComplete: () => s.complete,
      save: () => clone(s),
      history: () => s.history.slice(),
      exists: (path) => exists(path),
      world: () => ({ id: world.id, title: world.title || "PacTerminus", exam: !!exam,
        examTitle: exam ? exam.title : null, minutes: limit ? limit / 60000 : null }),
      // exam only
      isSubmitted: () => !!s.submittedAt,
      elapsed, timeLeft,
      expire() { out = []; if (exam && !s.submittedAt && timeLeft() <= 0) submit("time"); return out; },
      record, score,
    };
  }

  // Teacher side: replay an exam record into a fresh game and score it.
  function grade(makeWorld, rec) {
    const world = makeWorld({ user: rec.user });
    if (rec.world !== world.id) throw new Error(`record is for ${rec.world}, not ${world.id}`);
    let t = rec.startedAt || 0;
    const g = createGame(makeWorld, { user: rec.user, minutes: rec.minutes || undefined, now: () => t });
    g.begin();
    for (const e of rec.log || []) { t = e.t; g.run(e.line); }
    return Object.assign(g.score(), { user: rec.user, world: rec.world, submitted: g.isSubmitted(),
      submittedHow: rec.submittedHow, minutesUsed: Math.round(g.elapsed() / 6000) / 10,
      versionMatches: rec.worldVersion === world.version, commands: (rec.log || []).length });
  }

  root.PacTerminus = { createGame, grade, normalize };
})(typeof window !== "undefined" ? window : globalThis);
