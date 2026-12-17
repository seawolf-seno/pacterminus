// Technology Foundations final exam: "Last Issue". The Wolf Post's newsroom folder is
// a mess on print day. Same commands as the quest, but the tasks say what to do, not
// which command to type, and they can be done in any order.
// Tasks are scored from the final state of the files (and saved answers) by the
// teacher's grader (tools/grade.mjs); the student never sees a score.
// Each student gets a variant chosen from their username: the password, the deadline,
// where the glasses are, the hidden note's name and which story is misspelled. So a
// classmate's answers are (usually) wrong answers. The grader replays each record with
// the same username, so it rebuilds the same variant.
// Bump `version` when you change the map or tasks.
(function (root) {
  "use strict";

  const HOME = "/wolf-post/newsroom";

  const dir = (desc, children = {}, extra = {}) => ({ type: "dir", desc, children, ...extra });
  const file = (text, extra = {}) => ({ type: "file", text: text.trim(), ...extra });
  const sign = (text) => file(text, { fixed: "it's pinned to the wall." });
  // Files the tasks track carry an id, so they're found wherever the student moves them.
  const tracked = (id, text) => file(text, { id });

  const styleGuide = (deadline) => `
THE WOLF POST STYLE GUIDE
=========================
Write for a reader who wasn't there.
Use the active voice: "The team won," not "The game was won by the team."
Spell out numbers one through nine; use digits for 10 and up.
Use the school's full name the first time: Pacifica Christian High School.
After that, "Pacifica" is fine.
Our mascot is the Seawolf. Our teams are the Seawolves.
Headlines use sentence case: "Robotics team builds a better arm."
Never put a period at the end of a headline.
Every story needs a byline. Every photo needs a credit.
Quotes are exact. If you didn't write it down, don't put it in quotes.
Ask permission before you photograph someone up close.
Check every name twice. Then check it a third time.
Dates: "Dec. 4," not "December 4th."
Times: "3 p.m.," not "3:00 PM."
Write "percent," not "%," in story text.
No exclamation points in news stories. Save them for the sports page.
Keep paragraphs short: one to three sentences.
Lead with the most important fact.
A good lede answers who, what, when and where.
Put the "why" in the second paragraph if it doesn't fit in the first.
Captions are full sentences, in the present tense.
Opinion pieces go on page 4 and are labeled OPINION.
Corrections run on page 2, in a box, as soon as we find the mistake.
Never publish a rumor. If you can't confirm it, it isn't news yet.
File names: section-topic.txt, all lowercase, dashes instead of spaces.
Photos: photo-topic.jpg, same rules.
Drafts go in drafts/ until an editor signs off.
The masthead lists every editor. Never delete it.
Back up your work before you rename or move a lot of files.
The inbox is not a filing system.
Spam goes in the trash, not in the paper.
Use "Wi-Fi," "email" and "website."
"Seawolf Campus" and "Main Campus" are capitalized.
Street names: "18th Street," "20th Street," "Wilshire Boulevard."
Spell out "Street" and "Boulevard" in story text.
Sports scores: winner first, "Pacifica 54, Visitors 49."
Club names are capitalized: Science Olympiad, Associated Student Government.
DEADLINE: files go to the print shop by ${deadline} p.m. on print day. No exceptions.
After that, the printer runs and nothing else gets in.
Photographers turn in photos the day before print day.
Editors read every story out loud once before it goes to print.
If a story is late, the editor in chief decides whether it runs.
Page 1 is for news. Page 8 is for sports.
The crossword is on page 7. Its answers are on page 7, upside down.
Ads must be approved by Mr. Eno.
Thank your sources. Send them the story when it runs.
When in doubt, leave it out.
`;

  // ---- variants ---------------------------------------------------------------------
  const PASSWORDS = ["tidepool", "driftwood", "sandpiper", "starfish", "seaglass", "riptide",
    "boardwalk", "pelican", "sandbar", "kelpbed", "jetty", "lifeguard"];
  const DEADLINES = ["2:45", "1:30", "3:10", "2:15", "12:50", "1:05", "2:20", "3:35"];
  const GLASSES = ["2023/spring", "2023/fall", "2024/spring", "2024/fall", "2025/spring", "2025/fall"];
  const NOTES = [".note-from-last-editor.txt", ".for-next-year.txt", ".dont-lose-this.txt", ".old-editor-notes.txt"];
  const STORY_FILES = {
    "story-chapel": ["story-chapel.txt", "story-chaple.txt", "CHAPEL THIS SEMESTER\nThe worship team played every week, and the whole school sang along."],
    "story-robotics": ["story-robotics.txt", "story-robtics.txt", "ROBOTICS TEAM BUILDS A BETTER ARM\nThe arm picked up a cup on its third try. The team calls that a win."],
    "story-food": ["story-food-drive.txt", "story-food-dirve.txt", "FOOD DRIVE BREAKS ITS RECORD\nThe food drive filled the commons, then the hallway outside it."],
    "story-retreat": ["story-retreat.txt", "story-retreet.txt", "RETREAT RECAP\nRain, mud, a skit about a lost trophy, and nobody went home dry."],
  };
  const ISSUES = {
    "2023/spring": "Spring 2023, issue 1. The robotics team's first robot.",
    "2023/fall": "Fall 2023, issue 1. A new chapel band.",
    "2024/spring": "Spring 2024, issue 1. A story about a very large sandwich.",
    "2024/fall": "Fall 2024, issue 1. Homecoming on a boat.",
    "2025/spring": "Spring 2025, issue 1. The new STEM lab opens.",
    "2025/fall": "Fall 2025, issue 1. Spirit Week results.",
  };

  // Same username, same variant, on every machine and in the grader.
  function variantFor(user) {
    let h = 2166136261;
    for (const ch of "foundations-final:" + String(user || "")) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
    const pick = (list) => { h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0; h = (h ^ (h >>> 13)) >>> 0; return list[h % list.length]; };
    return {
      password: pick(PASSWORDS), deadline: pick(DEADLINES), glasses: pick(GLASSES),
      note: pick(NOTES), typo: pick(Object.keys(STORY_FILES)),
    };
  }

  function build(v) {
    const inbox = {};
    for (const [id, [good, bad, text]] of Object.entries(STORY_FILES)) inbox[id === v.typo ? bad : good] = tracked(id, text);
    Object.assign(inbox, {
      "photo-pier.jpg": tracked("photo-pier", "[photo] The Santa Monica Pier at sunset, Ferris wheel lit up."),
      "photo-concert.jpg": tracked("photo-concert", "[photo] The winter concert: a choir in Christmas sweaters."),
      "photo-mud-pit.jpg": tracked("photo-mud", "[photo] The retreat mud pit. You can't tell who anyone is."),
      "spam-free-hoodies.txt": tracked("spam-hoodies", "FREE HOODIES!!! Just reply with your password!!!"),
      "spam-win-a-phone.txt": tracked("spam-phone", "Congratulations, you won a phone. Click the link to claim it."),
      "spam-click-here.txt": tracked("spam-click", "click here click here click here"),
    });

    const years = {};
    for (const [spot, text] of Object.entries(ISSUES)) {
      const [year, term] = spot.split("/");
      years[year] = years[year] || dir(`The ${year} issues.`, {});
      const folder = dir(`${term[0].toUpperCase() + term.slice(1)} ${year}.`, { "issue-1.txt": file("WOLF POST. " + text) });
      if (spot === v.glasses) folder.children["glasses.txt"] = file("Mr. Eno's reading glasses, folded on top of an old issue. Found them!", { id: "glasses" });
      years[year].children[term] = folder;
    }

    return dir("Pacifica, finals week. Everyone is a little quieter than usual.", {
      "wolf-post": dir("The Wolf Post, Pacifica's student newspaper.", {
        newsroom: dir("The newsroom. Coffee cups, a dying plant, and a wall clock that's always five minutes fast. The last issue of the semester prints today.", {
          "README.txt": sign(`
FROM MR. ENO, ADVISER                                        PRINT DAY

Our tech editor is out sick, and the newsroom folder is a disaster.
You're the tech editor today.

Everything people sent in this week is dumped in inbox/. Before the
issue can print, the stories, photos and junk need sorting, a few
questions need answers, and the issue has to reach the print shop.

Type tasks to see what needs doing. Do them in any order.
Don't delete masthead.txt, the issue, or anyone's story or photo.

Thank you. The paper's in good hands.            — Mr. Eno
`),
          "masthead.txt": tracked("masthead", `
THE WOLF POST · Pacifica Christian High School · Santa Monica
Editor in chief · News editor · Sports editor · Photo editor · Tech editor
Adviser: Mr. Eno
`),
          "issue-final.txt": tracked("issue", `
THE WOLF POST — LAST ISSUE OF THE SEMESTER
Page 1: Food drive breaks its record · Page 3: Robotics builds a better arm
Page 5: Chapel this semester · Page 6: Retreat recap · Page 8: Sports
(Layout locked. Ready to print.)
`),
          inbox: dir("The inbox. Everything anyone sent this week, dumped in one folder.", inbox),
          photos: dir("The photos folder. Photos for this issue go here.", {
            "photo-cover.jpg": tracked("photo-cover", "[photo] The front page photo: canned food stacked to the ceiling."),
          }),
        }),
        archive: dir("The archive: old issues going back years. Mr. Eno says it's organized. Mr. Eno is an optimist.", {
          "style-guide.txt": file(styleGuide(v.deadline)),
          [v.note]: file(`
To next year's tech editor:

The print shop computer asks for a password before it'll take files.
It's ${v.password}. (Don't tell anyone I wrote it down.)

Good luck. Back up everything.
`),
          ...years,
        }),
      }),
      "main-campus": dir("Main Campus, 18th Street. Mostly empty: everyone is studying.", {
        library: dir("The library, full of students cramming for finals. Shh.", {
          "quiet-sign.txt": sign("QUIET PLEASE. FINALS WEEK."),
        }),
      }),
      "seawolf-campus": dir("Seawolf Campus, 20th Street.", {
        "print-shop": dir("The print shop. A big printer hums, waiting for the issue.", {
          "printer.txt": sign("The printer's screen says: READY. WAITING FOR issue-final.txt"),
        }),
      }),
    });
  }

  // The course's Canvas learning objectives (OmaMastery plan.toml ids) this exam shows.
  // The course's other objectives (history of technology, AI research, GitHub,
  // programming) aren't something a file-system exam can show, so they aren't here.
  const OBJECTIVES = [
    { id: "terminal-fundamentals", title: "Terminal Fundamentals" },
    { id: "organize-your-digital-life", title: "Organize Your Digital Life" },
  ];

  // ---- hints about the student's own work ---------------------------------------------
  // The second `hint <n>` on a task calls its mine(h) (see examHint in engine.js). These only
  // point at what the student could see for themselves with ls or history: where a file
  // is, what they haven't tried yet. They never say a task is done or an answer is right,
  // and they never name anything the task doesn't (the password, the deadline, where the
  // glasses are). When nothing looks off they say how to check, not "you're done".
  const INBOX = HOME + "/inbox";
  const STORIES = HOME + "/stories";
  const PHOTOS = HOME + "/photos";
  const PRINT_SHOP = "/seawolf-campus/print-shop";
  const PHOTO_IDS = { "photo-pier": "photo-pier.jpg", "photo-concert": "photo-concert.jpg", "photo-mud": "photo-mud-pit.jpg" };
  const SPAM_IDS = { "spam-hoodies": "spam-free-hoodies.txt", "spam-phone": "spam-win-a-phone.txt", "spam-click": "spam-click-here.txt" };
  const KEEP_NAMES = { masthead: "masthead.txt", issue: "issue-final.txt", "photo-cover": "photo-cover.jpg", ...PHOTO_IDS };

  const nice = (path) => (path === HOME ? "~" : path.startsWith(HOME + "/") ? "~" + path.slice(HOME.length) : path);
  const folderOf = (path) => path.slice(0, path.lastIndexOf("/")) || "/";
  const nameOf = (path) => path.slice(path.lastIndexOf("/") + 1);
  const list = (items) => items.length < 2 ? items.join("") : items.slice(0, -1).join(", ") + " and " + items[items.length - 1];
  const gone = (name) => `${name} isn't anywhere in the files any more: it was removed, or another file was moved on top of it. Raise your hand and tell your teacher.`;
  // Every folder named `name`, anywhere.
  function foldersNamed(h, name) {
    const found = [];
    (function walk(node, path) {
      if (node.type !== "dir") return;
      for (const [n, c] of Object.entries(node.children)) {
        if (n === name && c.type === "dir") found.push(path + "/" + n);
        walk(c, path + "/" + n);
      }
    })(h.get("/"), "");
    return found;
  }
  const storiesIsFile = (h) => { const n = h.get(STORIES); return !!n && n.type === "file"; };
  const STORIES_FILE = "Your ~/stories is a file, not a folder. That happens when a story is moved to stories before the folder exists: mv renames the story to \"stories\" instead. cat ~/stories shows which story it is. Rename it back (mv ~/stories ~/inbox/<its old name>), then make the folder with mkdir.";

  // Files that should all end up in `dest`: what's still in the inbox, copied, elsewhere or gone.
  function sortHint(h, ids, dest, what) {
    if (dest === STORIES && storiesIsFile(h)) return STORIES_FILE;
    if (!h.get(dest)) return `There's no ${nice(dest)} folder yet. Make it first: moving a file to a folder that doesn't exist renames the file instead.`;
    const left = [], twice = [], astray = [], lost = [];
    for (const [id, name] of Object.entries(ids)) {
      const at = h.find(id);
      if (!at.length) lost.push(name);
      else if (at.length > 1) twice.push(`${nameOf(at[0])} is in ${list(at.map((p) => nice(folderOf(p)) + "/"))}`);
      else if (folderOf(at[0]) === INBOX) left.push(nameOf(at[0]));
      else if (folderOf(at[0]) !== dest) astray.push(`${nameOf(at[0])} is in ${nice(folderOf(at[0]))}/`);
    }
    if (lost.length) return gone(lost[0]);
    if (twice.length) return `${twice[0]}: that's a copy (cp makes copies). Remove the extra one with rm; keep the one in ${nice(dest)}/.`;
    if (left.length) return `${left.length} ${what}${left.length > 1 ? "s are" : " is"} still in the inbox: ${list(left)}. From the newsroom: mv inbox/<name> ${nice(dest).replace("~/", "")}`;
    if (astray.length) return `${astray[0]}, not ${nice(dest)}/. mv can move it again.`;
    return `To check your work yourself: ls ~/inbox, then ls ${nice(dest)}.`;
  }

  // Which of the student's typed commands match.
  const typedLike = (h, re) => h.typed.filter((line) => re.test(line));

  const tasksMine = (v) => {
    const [fixed, misspelled] = STORY_FILES[v.typo];
    const storyIds = Object.fromEntries(Object.entries(STORY_FILES).map(([id, [good, bad]]) => [id, id === v.typo ? bad : good]));
    const termFolders = GLASSES.map((spot) => "/wolf-post/archive/" + spot);
    return {
      "home-path": (h) => {
        if (!typedLike(h, /^pwd\b/).length) return "You haven't run pwd yet. cd ~ takes you home; then pwd prints the full path of where you are. Answer 1 with exactly what it prints.";
        return "When you're home (cd ~), pwd prints the full path. Compare it with your answer letter by letter; tasks shows your saved answer.";
      },
      "make-stories": (h) => {
        if (storiesIsFile(h)) return STORIES_FILE;
        const elsewhere = foldersNamed(h, "stories").filter((p) => p !== STORIES);
        if (!h.get(STORIES) && elsewhere.length) return `You made a stories folder at ${nice(elsewhere[0])}. The task wants it inside the newsroom: ~/stories. Make one there; mv can't move folders here, but an empty extra folder does no harm.`;
        if (!h.get(STORIES)) return "There's no stories folder in the newsroom yet. Go there with cd ~, then use the command that makes a folder.";
        return "To check your work yourself: ls ~ . A folder shows with / at the end of its name.";
      },
      "move-stories": (h) => sortHint(h, storyIds, STORIES, "story file"),
      "move-photos": (h) => sortHint(h, PHOTO_IDS, PHOTOS, "photo"),
      "delete-spam": (h) => {
        for (const [id, name] of Object.entries(KEEP_NAMES)) if (!h.find(id).length) return gone(name);
        for (const id of Object.keys(STORY_FILES)) if (!h.find(id).length) return gone(storyIds[id]);
        const left = [], astray = [];
        for (const [id, name] of Object.entries(SPAM_IDS)) {
          for (const p of h.find(id)) (folderOf(p) === INBOX ? left : astray).push(folderOf(p) === INBOX ? name : `${nameOf(p)} is in ${nice(folderOf(p))}/`);
        }
        if (astray.length) return `${astray[0]}. The task says delete the spam, not move it: rm removes a file.`;
        if (left.length) return `${left.length} spam file${left.length > 1 ? "s are" : " is"} still in the inbox: ${list(left)}. rm removes one; check the name before you press Enter.`;
        return "To check your work yourself: ls ~/inbox. Only spam should be gone; nothing else.";
      },
      "fix-name": (h) => {
        if (storiesIsFile(h)) return STORIES_FILE;
        const at = h.find(v.typo);
        if (!at.length) return gone(misspelled);
        const p = at[0];
        if (nameOf(p) !== fixed) return `No story is named ${fixed} yet. Compare the story names in ${nice(folderOf(p))}/ with ${fixed}, letter by letter. mv renames: mv <old name> <new name>, and the new name can include stories/.`;
        if (folderOf(p) !== STORIES) return `${fixed} is in ${nice(folderOf(p))}/, not ~/stories/. mv can move it there.`;
        return "To check your work yourself: ls ~/stories, and compare each name with the task, letter by letter.";
      },
      password: (h) => {
        if (!typedLike(h, /^ls\b.*\s-\w*a/).length) return "You haven't used ls -a yet. Plain ls hides names that start with a dot. Go to the archive and try ls -a there.";
        if (!typedLike(h, /^cat\b.*(^|[\s/])\.[^\s/.]/).length) return "You've used ls -a. Names starting with a dot are files like any other: cat opens them. Type the dot as part of the name (Tab can finish it).";
        return "You've opened a hidden file. Read it again for the print shop's password, then answer 7 with just that word.";
      },
      deadline: (h) => {
        const greps = typedLike(h, /^grep\b/);
        if (!greps.length) return "grep <word> <file> prints only the lines with that word. Try it on the style guide in the archive, with a word you'd expect on the deadline's line.";
        if (!greps.some((g) => /style-guide/.test(g))) return "Your greps haven't searched style-guide.txt. It's in the archive: from the newsroom, ../archive/style-guide.txt.";
        if (!greps.some((g) => /\s-i\b/.test(g))) return "grep matches upper and lower case exactly, and the style guide writes some words in CAPITALS. grep -i <word> <file> ignores case.";
        return "Look at the lines grep printed for a time of day. Answer 8 with that time.";
      },
      "send-issue": (h) => {
        const at = h.find("issue");
        if (!at.length) return gone("issue-final.txt");
        const home = at.includes(HOME + "/issue-final.txt");
        const shop = at.filter((p) => folderOf(p) === PRINT_SHOP);
        if (!home && shop.length) return `issue-final.txt isn't in the newsroom any more: it was moved, not copied. Copy the one in the print shop back to the newsroom with cp.`;
        if (!home) return `issue-final.txt is in ${nice(folderOf(at[0]))}/. The original belongs in the newsroom: mv can put it back.`;
        if (!shop.length) return "The print shop doesn't have a copy yet. Copy, don't move: cp <file> <place>. A place that starts with / works from anywhere.";
        return `To check your work yourself: ls ~ and ls ${PRINT_SHOP}. Both should have the issue.`;
      },
      glasses: (h) => {
        const notYet = termFolders.filter((f) => !h.seen.includes(f)).map((f) => f.replace("/wolf-post/archive/", ""));
        if (notYet.length === termFolders.length) return "The archive has a folder for each year, and inside each a folder for each term. Look inside each term's folder with ls, for example ls /wolf-post/archive/2023/spring.";
        if (notYet.length) return `You've looked inside ${termFolders.length - notYet.length} of the archive's ${termFolders.length} term folders. Not yet: ${list(notYet)}. When you find them, cd there and run pwd for the full path.`;
        return "You've looked in every term folder. Go back to the one with the glasses, cd into it, and run pwd: answer 10 with what it prints.";
      },
    };
  };

  // What students see. How each task is scored lives in keys/foundations-final.js, which
  // the grader loads and the site and package never ship.
  const tasksFor = (v) => {
    const fixed = STORY_FILES[v.typo][0];
    const mine = tasksMine(v);
    return withMine(mine, [
      { id: "home-path", points: 5, kind: "question", objectives: ["terminal-fundamentals"],
        text: "Question: what is the full path of your home folder (where README.txt is)? Start it with /.",
        hint: "Go home with cd ~, then ask the computer where you are." },
      { id: "make-stories", points: 5, kind: "files", objectives: ["organize-your-digital-life"],
        text: "Make a folder named stories inside the newsroom.",
        hint: "There's a command that makes folders. Make sure you're in the newsroom first, or use ~ in the name." },
      { id: "move-stories", points: 20, kind: "files", objectives: ["organize-your-digital-life"],
        text: "Move all four stories (the story-… files) out of the inbox and into stories/. Move them; don't leave copies behind.",
        hint: "Move one file at a time. From the newsroom, the inbox's files are at inbox/<name>." },
      { id: "move-photos", points: 10, kind: "files", objectives: ["organize-your-digital-life"],
        text: "Move the three new photos (the .jpg files) from the inbox into photos/.",
        hint: "Same as the stories, but into photos/. Tab finishes long names for you." },
      { id: "delete-spam", points: 10, kind: "files", objectives: ["organize-your-digital-life"],
        text: "Delete the three spam files from the inbox, and nothing else.",
        hint: "Removing is forever here: there's no trash can. Check each name before you press Enter." },
      { id: "fix-name", points: 10, kind: "files", objectives: ["organize-your-digital-life"],
        text: `One story's file name is misspelled. Rename it to ${fixed}, and make sure it ends up in stories/.`,
        hint: "The command that moves files also renames them: give it the old name and the new name." },
      { id: "password", points: 10, kind: "question", objectives: ["terminal-fundamentals"],
        text: "Question: last year's editor left a note somewhere in the archive that you can't see at first. What password does it give for the print shop?",
        hint: "Some names are hidden: they start with a dot. One option for ls shows them." },
      { id: "deadline", points: 10, kind: "question", objectives: ["terminal-fundamentals"],
        text: "Question: the style guide in the archive is long. Without reading all of it, find the print deadline. What time is it?",
        hint: "grep shows only the lines with a word in them. If it finds nothing, think about upper and lower case." },
      { id: "send-issue", points: 10, kind: "files", objectives: ["terminal-fundamentals", "organize-your-digital-life"],
        text: "Send a copy of issue-final.txt to the print shop (/seawolf-campus/print-shop). The original stays in the newsroom.",
        hint: "Copy, don't move. A path that starts with / works from anywhere." },
      { id: "glasses", points: 10, kind: "question", objectives: ["terminal-fundamentals"],
        text: "Question: Mr. Eno lost his reading glasses somewhere in the archive's folders. What is the full path of the folder they're in? Start it with /.",
        hint: "Look inside each folder of the archive with ls. pwd tells you the full path of where you're standing." },
    ]);
  };
  const withMine = (mine, tasks) => tasks.map((t) => (mine[t.id] ? Object.assign(t, { mine: mine[t.id] }) : t));

  // The grader's key, when it's loaded, adds check/answer/expected to each task.
  const withKey = (tasks, v) => {
    const key = root.PacTerminusKeys && root.PacTerminusKeys["foundations-final"];
    if (!key) return tasks;
    const k = key(v, { HOME, STORY_FILES });
    return tasks.map((t) => Object.assign({}, t, k[t.id]));
  };

  const intro = `
PacTerminus · TECHNOLOGY FOUNDATIONS FINAL

It's print day for the last Wolf Post of the semester, and you're the tech editor.

How this works:
  · tasks             shows what needs doing. Do the tasks in any order.
  · answer 1 <text>   saves your answer to a question (answer again to change it).
  · hint <n>          gives a nudge on task n. Your teacher sees how many hints you used.
  · submit            hands in your exam. After that, nothing changes.
Your work saves as you go. If the window closes, open it again and carry on.
Start by reading README.txt.
`;

  const ENDING = "The printer starts up. The last issue of the semester is on its way.\nThank you, tech editor. Raise your hand to tell your teacher you're done.";

  const make = (opts = {}) => {
    const v = variantFor(opts.user);
    return {
      id: "foundations-final",
      title: "PacTerminus Exam",
      version: 2,
      variant: v,
      home: HOME,
      fs: JSON.parse(JSON.stringify(build(v))),
      steps: [],
      intro,
      welcomeBack: "Welcome back, tech editor.",
      exam: {
        title: "Technology Foundations Final",
        tasks: withKey(tasksFor(v), v),
        hints: "counted", // "counted": allowed and reported; "off": no hints
        hintCost: 0, // points taken off per hint used
        askBeforeRemoving: true, // rm, and an mv or cp that replaces a file, ask once first
        minutes: null, // a time limit; the launcher can set one with --minutes
        reminder: "Type tasks to see the list · answer <n> <text> · hint <n> · submit when you're done",
        ending: ENDING,
        course: "Technology Foundations",
        objectives: OBJECTIVES,
      },
    };
  };
  make.variantFor = variantFor;
  make.storyFiles = Object.fromEntries(Object.entries(STORY_FILES).map(([id, [good, bad]]) => [id, { good, bad }]));

  (root.PacTerminusWorlds = root.PacTerminusWorlds || {})["foundations-final"] = make;
})(typeof window !== "undefined" ? window : globalThis);
