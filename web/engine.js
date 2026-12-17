// PacTerminus engine: a tiny pretend file system and shell. No DOM here, so the
// whole game can be played from a test (test/playthrough.mjs).
(function (root) {
  "use strict";

  const COMMANDS = ["ls", "cd", "pwd", "cat", "mv", "cp", "rm", "mkdir", "grep",
    "help", "hint", "man", "clear", "whoami", "history", "restart"];
  const EXAM_COMMANDS = ["tasks", "answer", "submit", "time"];
  const SHELL = ["ls", "cd", "pwd", "cat", "mv", "cp", "rm", "mkdir", "grep"];
  // A world with shell: "plus" (the Advanced exam) also gets these, plus pipes (a | b),
  // saving output (> file, >> file) and * wildcards. Other worlds behave exactly as before.
  const PLUS = ["echo", "wc", "head", "tail", "sort", "uniq", "cut", "find"];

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
    echo: "echo <words>  Print the words. echo hello > note.txt saves them in a file.",
    wc: "wc [-l] [file]  Count lines, words and characters. -l counts lines only.",
    head: "head [-n N] [file]  Show the first N lines (10 if you don't say).",
    tail: "tail [-n N] [file]  Show the last N lines (10 if you don't say). tail -n +2 shows everything from line 2 on.",
    sort: "sort [-n] [-r] [-u] [-t ,] [-k N] [file]  Sort lines. -n by number, -r reversed, -u drops repeats, -t , -k 2 sorts by the 2nd comma-separated field.",
    uniq: "uniq [-c] [file]  Drop lines that repeat the line just before. -c counts them. Sort first.",
    cut: "cut -d , -f 2,3 [file]  Keep only some fields of each line (here the 2nd and 3rd, split at commas).",
    find: "find [place] [-name pattern] [-type f|d]  List everything under a place. -name '*.txt' keeps matching names.",
  };
  const PLUS_MANUAL = {
    grep: "grep [-i] [-v] [-c] [-r] <word> [file or place...]  Show lines that contain <word>. -i ignores case, -v shows lines WITHOUT it, -c counts, -r searches every file in a place.",
    cat: "cat <file...>  Show what files say (several at once is fine).",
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
    const plus = world.shell === "plus";
    const limit = exam && (opts.minutes || exam.minutes) ? (opts.minutes || exam.minutes) * 60000 : null;
    let s = opts.save && opts.save.version === world.version &&
      (opts.save.world || "quest") === world.id ? opts.save : fresh(); // 0.1.0 saves have no world: they're quest saves
    let out = [];
    let confirmRestart = false, confirmSubmit = false;
    // Asking before removing: the line that asked, and whether this line repeats it.
    let asked = null, again = false, typed = "";

    function fresh() {
      return { world: world.id, version: world.version, fs: clone(world.fs), cwd: world.home, step: 0,
        complete: false, history: [], started: false,
        // exam only: every command with its time, saved answers, hints asked for
        log: [], answers: {}, hints: {}, startedAt: null, submittedAt: null, seen: [],
        // exam only: ask before rm or a replacing mv/cp. Kept in the state and the record, so
        // an exam started before this setting (and its replay) keeps working as it did.
        askFirst: opts.askFirst !== undefined ? !!opts.askFirst : !!(exam && exam.askBeforeRemoving),
        lost: [] }; // exam only: every file removed or replaced, for the teacher's report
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
    // Files removed or replaced, with the command that did it (the teacher's report).
    function lose(path, how) {
      if (!exam) return;
      s.lost = s.lost || [];
      s.lost.push({ t: now(), line: typed, path, how });
    }
    // In exams that ask first: true if the student must type the same line again.
    function askFirst(question) {
      if (!exam || !s.askFirst || again) return false;
      asked = typed;
      say(question + " There's no undo. To go ahead, type the same command again (↑ then Enter).", "hint");
      return true;
    }
    const names = (list) => list.length < 3 ? list.join(" and ") : list.slice(0, -1).join(", ") + " and " + list[list.length - 1];

    // Folders the student has looked in (cd or ls), for hints about their own work.
    function looked(path) {
      if (!exam) return;
      s.seen = s.seen || []; // saves from before this list have none
      if (!s.seen.includes(path) && s.seen.length < 500) s.seen.push(path);
    }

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
        looked(abs(target));
        const names = Object.keys(node.children).filter((n) => all || !n.startsWith(".")).sort();
        // An emptied folder says so; only a folder that really has hidden names hints at them.
        const hidden = !all && Object.keys(node.children).some((n) => n.startsWith("."));
        if (!names.length) say(hidden ? "(nothing you can see — some names are hidden)" : "(empty)", "dim");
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
        looked(s.cwd);
        out.push({ room: s.cwd });
        if (node.desc) say(node.desc, "desc");
        return true;
      },
      pwd() { say(s.cwd); return true; },
      cat(args, stdin) {
        if (plus && !args.length && stdin) { for (const l of stdin) say(l, "text"); return true; }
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
        const going = [];
        for (const a of files) {
          const node = get(a);
          const { dir, name } = parentOf(a);
          if (!node) { err(`rm: ${a}: no such file`); ok = false; continue; }
          if (node.fixed || node.keep) { err(`rm: ${a}: ${node.keep || "that's part of Pacifica. Leave it be."}`); ok = false; continue; }
          if (node.type === "dir" && !recursive) { err(`rm: ${a}: is a folder (rm only removes files)`); ok = false; continue; }
          if (node.type === "dir" && hasFixed(node)) { err(`rm: ${a}: let's not demolish the campus.`); ok = false; continue; }
          going.push({ a, dir, name, node });
        }
        // The same question for every file, so it never hints which files matter.
        if (going.length && askFirst(`rm: remove ${names(going.map((g) => g.a))}?`)) return true;
        for (const { a, dir, name, node } of going) {
          delete dir.children[name];
          lose(abs(a) + (node.type === "dir" ? "/" : ""), "removed");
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
      grep(args, stdin) {
        const flags = args.filter((a) => a.startsWith("-"));
        const rest = args.filter((a) => !a.startsWith("-"));
        const has = (f) => flags.some((x) => x.startsWith("-") && !x.startsWith("--") && x.includes(f));
        if (rest.length < 2 && !(plus && rest.length === 1 && stdin)) return err("grep: try grep <word> <file>"), false;
        let [pattern, ...files] = rest;
        const ci = plus ? has("i") : flags.includes("-i");
        const invert = plus && has("v"), count = plus && has("c");
        if (plus && has("r")) files = files.flatMap((f) => { const n = get(f); return n && n.type === "dir" ? walkFiles(f) : [f]; });
        const want = ci ? pattern.toLowerCase() : pattern;
        const sources = files.length ? files : [null];
        const many = sources.length > 1;
        let found = false;
        for (const f of sources) {
          let lines;
          if (f === null) lines = stdin;
          else {
            const node = get(f);
            if (!node || node.type !== "file") { err(`grep: ${f}: ${node ? "is a place (try grep -r)" : "no such file"}`); continue; }
            lines = node.text.split("\n");
          }
          let n = 0;
          for (const line of lines) {
            const hit = (ci ? line.toLowerCase() : line).includes(want);
            if (hit === invert) continue;
            n++;
            found = true;
            if (!count) out.push({ text: (many ? f + ": " : "") + line, cls: "text", mark: invert ? undefined : pattern, ci });
          }
          if (count) say((many ? f + ": " : "") + n, "text");
        }
        if (!found && !count) say(`(no lines ${invert ? "without" : "contain"} "${pattern}"${ci ? "" : " — grep cares about upper/lower case"})`, "dim");
        return found || count;
      },
      help() {
        say("Commands you can use:", "dim");
        for (const c of SHELL) say("  " + ((plus && PLUS_MANUAL[c]) || MANUAL[c]));
        if (plus) {
          for (const c of PLUS) say("  " + MANUAL[c]);
          say("Pipes and files: a | b sends a's output to b. > file saves output (replacing the file); >> file adds to the end. * matches any part of a name: rm logs/*.tmp", "dim");
        }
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
        const page = (plus && PLUS_MANUAL[args[0]]) || ((plus || !PLUS.includes(args[0])) && MANUAL[args[0]]);
        if (!page) return err(`man: no manual for ${args[0]}`), false;
        say(page);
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

    // ---- plus shell (worlds with shell: "plus") -----------------------------------
    const isFlag = (a) => /^-./.test(a);
    const linesOf = (text) => (text === "" ? [] : text.replace(/\n$/, "").split("\n"));
    function inputs(name, files, stdin) {
      if (!files.length) {
        if (stdin) return [{ name: null, lines: stdin }];
        err(`${name}: which file? Example: ${name} notes.txt   (or send it lines with |)`);
        return null;
      }
      const res = [];
      for (const f of files) {
        const node = get(f);
        if (!node) err(`${name}: ${f}: no such file`);
        else if (node.type === "dir") err(`${name}: ${f}: that's a place, not a file`);
        else res.push({ name: f, lines: linesOf(node.text) });
      }
      return res.length ? res : null;
    }
    // "-n 5" / "-n5" / "-5" style options; returns [opts, files]
    function options(args, withValue) {
      const o = {}, files = [];
      for (let i = 0; i < args.length; i++) {
        const a = args[i];
        if (/^-\d+$/.test(a) && withValue.includes("n")) { o.n = a.slice(1); continue; }
        if (!isFlag(a)) { files.push(a); continue; }
        for (let j = 1; j < a.length; j++) {
          const f = a[j];
          if (withValue.includes(f)) { o[f] = a.slice(j + 1) || args[++i]; break; }
          o[f] = true;
        }
      }
      return [o, files];
    }
    function walkFiles(start) {
      const found = [];
      (function walk(node, path) {
        for (const [n, c] of Object.entries(node.children).sort()) {
          const p = path.replace(/\/$/, "") + "/" + n;
          if (c.type === "dir") walk(c, p); else found.push(p);
        }
      })(get(start), start);
      return found;
    }
    const plusCmds = {
      echo(args) { say(args.join(" "), "text"); return true; },
      wc(args, stdin) {
        const [o, files] = options(args, "");
        const ins = inputs("wc", files, stdin);
        if (!ins) return false;
        const tot = [0, 0, 0];
        for (const f of ins) {
          const c = [f.lines.length, f.lines.join(" ").split(/\s+/).filter(Boolean).length, f.lines.reduce((a, l) => a + l.length + 1, 0)];
          c.forEach((v, i) => (tot[i] += v));
          say((o.l ? `${c[0]}` : c.join(" ")) + (f.name ? " " + f.name : ""), "text");
        }
        if (ins.length > 1) say((o.l ? `${tot[0]}` : tot.join(" ")) + " total", "text");
        return true;
      },
      head(args, stdin) { return ends("head", args, stdin, (l, n) => l.slice(0, n)); },
      tail(args, stdin) { return ends("tail", args, stdin, (l, n, from) => (from ? l.slice(n - 1) : n ? l.slice(-n) : [])); },
      sort(args, stdin) {
        const [o, files] = options(args, "tk");
        const ins = inputs("sort", files, stdin);
        if (!ins) return false;
        const sep = o.t || null, k = parseInt(o.k, 10) || 0;
        const key = (l) => (k ? (sep ? l.split(sep) : l.trim().split(/\s+/))[k - 1] || "" : l);
        let lines = ins.flatMap((f) => f.lines);
        lines.sort((a, b) => {
          const x = key(a), y = key(b);
          if (o.n) { const d = (parseFloat(x) || 0) - (parseFloat(y) || 0); if (d) return d; }
          return x < y ? -1 : x > y ? 1 : 0;
        });
        if (o.r) lines.reverse();
        if (o.u) lines = lines.filter((l, i) => i === 0 || key(l) !== key(lines[i - 1]));
        for (const l of lines) say(l, "text");
        return true;
      },
      uniq(args, stdin) {
        const [o, files] = options(args, "");
        const ins = inputs("uniq", files, stdin);
        if (!ins) return false;
        const lines = ins.flatMap((f) => f.lines);
        for (let i = 0; i < lines.length;) {
          let j = i;
          while (j < lines.length && lines[j] === lines[i]) j++;
          say((o.c ? String(j - i).padStart(4) + " " : "") + lines[i], "text");
          i = j;
        }
        return true;
      },
      cut(args, stdin) {
        const [o, files] = options(args, "df");
        if (!o.f) return err("cut: which fields? Example: cut -d , -f 2 scores.csv"), false;
        const want = String(o.f).split(",").map((x) => parseInt(x, 10)).filter((x) => x > 0);
        const ins = inputs("cut", files, stdin);
        if (!ins) return false;
        const d = o.d || "\t";
        for (const f of ins) for (const l of f.lines) say(l.includes(d) ? want.map((i) => l.split(d)[i - 1]).filter((x) => x !== undefined).join(d) : l, "text");
        return true;
      },
      find(args) {
        let start = null, pat = null, type = null;
        for (let i = 0; i < args.length; i++) {
          if (args[i] === "-name") pat = args[++i];
          else if (args[i] === "-type") type = args[++i];
          else if (isFlag(args[i])) return err(`find: ${args[i]}: try find <place> -name '*.txt' -type f`), false;
          else if (start === null) start = args[i];
        }
        start = start || ".";
        const node = get(start);
        if (!node) return err(`find: ${start}: no place by that name`), false;
        if (node.type !== "dir") { say(start, "text"); return true; }
        const re = pat ? globRe(pat) : null;
        (function walk(n, path) {
          for (const [k, c] of Object.entries(n.children).sort()) {
            const p = path.replace(/\/$/, "") + "/" + k;
            if ((!re || re.test(k)) && (!type || (type === "d") === (c.type === "dir"))) say(p, "text");
            if (c.type === "dir") walk(c, p);
          }
        })(node, start);
        return true;
      },
    };
    function ends(name, args, stdin, pick) {
      const [o, files] = options(args, "n");
      const from = name === "tail" && /^\+/.test(o.n || ""); // tail -n +2: from line 2 on
      const n = o.n === undefined ? 10 : parseInt(String(o.n).replace(/^\+/, ""), 10);
      if (!(n >= 0)) return err(`${name}: -n wants a number, like ${name} -n 5`), false;
      const ins = inputs(name, files, stdin);
      if (!ins) return false;
      for (const f of ins) {
        if (ins.length > 1) say(`==> ${f.name} <==`, "dim");
        for (const l of pick(f.lines, n, from)) say(l, "text");
      }
      return true;
    }
    const globRe = (p) => new RegExp("^" + p.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".") + "$");
    function glob(word) {
      const slash = word.lastIndexOf("/");
      const base = slash >= 0 ? word.slice(0, slash + 1) : "";
      const pat = word.slice(slash + 1);
      if (/[*?]/.test(base)) return [];
      const dir = get(base || ".");
      if (!dir || dir.type !== "dir") return [];
      const re = globRe(pat);
      return Object.keys(dir.children).filter((n) => re.test(n) && (pat.startsWith(".") || !n.startsWith("."))).sort().map((n) => base + n);
    }
    // Split a line into words and the operators | > >>, keeping track of quoted words (no wildcards in those).
    function lex(text) {
      const toks = [];
      let cur = null, q = null;
      const push = () => { if (cur) toks.push(cur); cur = null; };
      for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (q) { if (c === q) q = null; else cur.t += c; continue; }
        if (c === '"' || c === "'") { if (!cur) cur = { t: "" }; cur.quoted = true; q = c; continue; }
        if (/\s/.test(c)) { push(); continue; }
        if (c === "|") { push(); toks.push({ op: "|" }); continue; }
        if (c === ">") { push(); if (text[i + 1] === ">") { toks.push({ op: ">>" }); i++; } else toks.push({ op: ">" }); continue; }
        if (!cur) cur = { t: "" };
        cur.t += c;
      }
      push();
      return toks;
    }
    function runLine(text) {
      const toks = lex(text);
      const stages = [[]];
      let redirect = null;
      for (let i = 0; i < toks.length; i++) {
        const k = toks[i];
        if (k.op === "|") { stages.push([]); continue; }
        if (k.op) {
          const f = toks[i + 1];
          if (!f || f.op) return { ok: (err(`${k.op}: which file should the output go to? Example: sort names.txt > sorted.txt`), false), cmd: (stages[0][0] || {}).t };
          redirect = { mode: k.op, path: f.t };
          i++;
          continue;
        }
        stages[stages.length - 1].push(k);
      }
      const cmd = (stages[0][0] || {}).t;
      if (stages.some((st) => !st.length)) return { ok: (err("|: there's a command missing on one side of a |"), false), cmd };
      let input = null, ok = true;
      stages.forEach((st, n) => {
        const last = n === stages.length - 1;
        const [c, ...rest] = st;
        // wildcards expand to matching names, except a quoted word or find's -name pattern
        const args = rest.flatMap((w, i) => (!w.quoted && /[*?]/.test(w.t) && (i === 0 || rest[i - 1].t !== "-name") && glob(w.t).length ? glob(w.t) : [w.t]));
        const capture = !last || !!redirect;
        const screen = out;
        out = [];
        ok = dispatch(c.t, args, input);
        const made = out;
        out = screen;
        if (!capture) { out.push(...made); return; }
        input = [];
        for (const e of made) {
          if (e.text != null && (e.cls === "text" || e.cls === "file" || e.cls === "dir" || !e.cls)) input.push(e.text);
          else out.push(e);
        }
      });
      if (redirect) ok = writeTo(redirect, input || []) && ok;
      return { ok, cmd };
    }
    function writeTo({ mode, path }, lines) {
      const node = get(path);
      const { dir, name } = parentOf(path);
      if (node && node.type === "dir") return err(`${mode} ${path}: that's a place, not a file`), false;
      if (!dir || dir.type !== "dir") return err(`${mode} ${path}: the place above it doesn't exist`), false;
      if (dir.locked) return err(dir.locked), false;
      if (node && (node.fixed || node.keep)) return err(`${mode} ${path}: ${node.keep || "that file is read-only."}`), false;
      if (!node && !validName(name)) return err(`${mode} ${path}: use letters, numbers, dashes or dots`), false;
      const text = lines.join("\n");
      if (node && mode === ">>") node.text = node.text ? node.text.replace(/\n$/, "") + (text ? "\n" + text : "") : text;
      else if (node) node.text = text;
      else dir.children[name] = { type: "file", text };
      return true;
    }

    function examHint(args) {
      if (exam.hints === "off") return err("hint: hints are off for this exam."), false;
      const n = parseInt(args[0], 10);
      const task = exam.tasks[n - 1];
      if (!task) return err("hint: which task? Example: hint 3  (each hint is noted for your teacher)"), false;
      const asked = s.hints[task.id] = (s.hints[task.id] || 0) + 1;
      // The first hint is the task's general nudge. Asking again, a task can look at the
      // student's own work (task.mine): only what they could see with ls or history, never
      // whether the task is done or an answer is right; the key isn't in the page anyway.
      let mine = null;
      if (asked > 1 && typeof task.mine === "function") {
        try { mine = task.mine(hintView()); } catch (e) { mine = null; }
      }
      say(mine || task.hint || "No hint for this one. Read the task again slowly.", "hint");
      if (asked === 1 && typeof task.mine === "function") say(`(Hint noted for your teacher. Type hint ${n} again for a hint about your own work.)`, "dim");
      else say("(Hint noted for your teacher.)", "dim");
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
        answers: clone(s.answers), hints: clone(s.hints), log: clone(s.log), askFirst: !!s.askFirst };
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
      if (existing && existing.type === "file" && askFirst(`${name}: there's already a file named ${destName} there; ${move ? "moving" : "copying"} ${from} would replace it.`)) return true;
      if (existing) lose(abs(to) + (dest && dest.type === "dir" ? "/" + destName : ""), `replaced by ${from}`);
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
    // What a hint may look at: the student's files, what they typed, where they've looked.
    const hintView = () => ({ get, exists, find, home: world.home, cwd: s.cwd,
      typed: s.log.map((e) => e.line), seen: (s.seen || []).slice(), answered: (id) => s.answers[id] != null });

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
      let [cmd, ...args] = tokenize(text);
      if (!cmd) return out;
      typed = text;
      again = asked === text; // the same line typed right after the question goes ahead
      asked = null;
      const first = plus ? (lex(text).find((k) => !k.op) || {}).t : cmd;
      if (first !== "restart") confirmRestart = false;
      if (first !== "submit") confirmSubmit = false;
      let ok;
      if (plus) ({ ok, cmd } = runLine(text));
      else ok = dispatch(cmd, args, null);
      if (!exam && (!s.complete || currentStep())) checkProgress({ cmd, args, ok, cwd: s.cwd });
      return out;
    }

    function dispatch(cmd, args, stdin) {
      if (cmds[cmd]) return cmds[cmd](args, stdin) !== false;
      if (plus && plusCmds[cmd]) return plusCmds[cmd](args, stdin) !== false;
      if (exam && examCmds[cmd]) return examCmds[cmd](args) !== false;
      if (cmd === "sudo") err("Nice try. Seawolves earn their privileges here. 🐺");
      else if (cmd === "exit" || cmd === "logout") say(exam ? "Type submit to hand in your exam." : "Finish the quest first — then the rest of your computer unlocks.", "hint");
      else err(`${cmd}: command not found. Type help to see what you can use.`);
      return false;
    }

    function tokenize(t) {
      return (t.match(/"[^"]*"|'[^']*'|\S+/g) || []).map((x) => x.replace(/^["']|["']$/g, ""));
    }

    function complete(line) {
      const toks = line.split(/\s+/);
      const last = toks[toks.length - 1];
      let options;
      if (toks.length === 1) options = COMMANDS.concat(plus ? PLUS : [], exam ? EXAM_COMMANDS : []).filter((c) => c.startsWith(last));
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
      lost: () => clone(s.lost || []),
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
    // A record from before askFirst existed has none: it replays as it was taken, without asking.
    const g = createGame(makeWorld, { user: rec.user, minutes: rec.minutes || undefined, now: () => t, askFirst: !!rec.askFirst });
    g.begin();
    for (const e of rec.log || []) { t = e.t; g.run(e.line); }
    return Object.assign(g.score(), { user: rec.user, world: rec.world, submitted: g.isSubmitted(),
      submittedHow: rec.submittedHow, minutesUsed: Math.round(g.elapsed() / 6000) / 10,
      versionMatches: rec.worldVersion === world.version, commands: (rec.log || []).length, lost: g.lost() });
  }

  root.PacTerminus = { createGame, grade, normalize };
})(typeof window !== "undefined" ? window : globalThis);
