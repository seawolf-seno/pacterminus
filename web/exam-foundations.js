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

  // ---- scoring helpers: return 0..1 ----------------------------------------------
  const inFolder = (g, id, folder) => {
    const at = g.find(id);
    return at.length === 1 && at[0].startsWith(folder + "/");
  };
  const share = (ids, ok) => ids.filter(ok).length / ids.length;

  const STORIES = Object.keys(STORY_FILES);
  const PHOTOS = ["photo-pier", "photo-concert", "photo-mud"];
  const SPAM = ["spam-hoodies", "spam-phone", "spam-click"];
  const KEEP = ["masthead", "issue", "photo-cover", ...STORIES, ...PHOTOS];

  // `expected` is only for the teacher's grade sheet.
  const tasksFor = (v) => {
    const fixed = STORY_FILES[v.typo][0];
    const glassesPath = "/wolf-post/archive/" + v.glasses;
    const time = new RegExp("^" + v.deadline.replace(":", "\\:") + " ?(pm|p\\.m)?$");
    return [
      { id: "home-path", points: 5, expected: HOME,
        text: "Question: what is the full path of your home folder (where README.txt is)? Start it with /.",
        answer: [HOME],
        hint: "Go home with cd ~, then ask the computer where you are." },
      { id: "make-stories", points: 5,
        text: "Make a folder named stories inside the newsroom.",
        check: (g) => { const n = g.get(HOME + "/stories"); return !!n && n.type === "dir"; },
        hint: "There's a command that makes folders. Make sure you're in the newsroom first, or use ~ in the name." },
      { id: "move-stories", points: 20,
        text: "Move all four stories (the story-… files) out of the inbox and into stories/. Move them; don't leave copies behind.",
        check: (g) => share(STORIES, (id) => inFolder(g, id, HOME + "/stories")),
        hint: "Move one file at a time. From the newsroom, the inbox's files are at inbox/<name>." },
      { id: "move-photos", points: 10,
        text: "Move the three new photos (the .jpg files) from the inbox into photos/.",
        check: (g) => share(PHOTOS, (id) => inFolder(g, id, HOME + "/photos")),
        hint: "Same as the stories, but into photos/. Tab finishes long names for you." },
      { id: "delete-spam", points: 10,
        text: "Delete the three spam files from the inbox, and nothing else.",
        check: (g) => (KEEP.every((id) => g.find(id).length) ? share(SPAM, (id) => !g.find(id).length) : 0),
        hint: "Removing is forever here: there's no trash can. Check each name before you press Enter." },
      { id: "fix-name", points: 10, expected: "stories/" + fixed,
        text: `One story's file name is misspelled. Rename it to ${fixed}, and make sure it ends up in stories/.`,
        check: (g) => {
          const at = g.find(v.typo);
          if (at.includes(HOME + "/stories/" + fixed)) return 1;
          return at.some((p) => p.endsWith("/" + fixed)) ? 0.5 : 0;
        },
        hint: "The command that moves files also renames them: give it the old name and the new name." },
      { id: "password", points: 10, expected: v.password,
        text: "Question: last year's editor left a note somewhere in the archive that you can't see at first. What password does it give for the print shop?",
        answer: [v.password],
        hint: "Some names are hidden: they start with a dot. One option for ls shows them." },
      { id: "deadline", points: 10, expected: v.deadline + " p.m.",
        text: "Question: the style guide in the archive is long. Without reading all of it, find the print deadline. What time is it?",
        answer: (a) => time.test(a.replace(/\.$/, "")),
        hint: "grep shows only the lines with a word in them. If it finds nothing, think about upper and lower case." },
      { id: "send-issue", points: 10,
        text: "Send a copy of issue-final.txt to the print shop (/seawolf-campus/print-shop). The original stays in the newsroom.",
        check: (g) => {
          const at = g.find("issue");
          const printed = at.some((p) => p.startsWith("/seawolf-campus/print-shop/"));
          if (!printed) return 0;
          return at.includes(HOME + "/issue-final.txt") ? 1 : 0.5;
        },
        hint: "Copy, don't move. A path that starts with / works from anywhere." },
      { id: "glasses", points: 10, expected: glassesPath,
        text: "Question: Mr. Eno lost his reading glasses somewhere in the archive's folders. What is the full path of the folder they're in? Start it with /.",
        answer: [glassesPath],
        hint: "Look inside each folder of the archive with ls. pwd tells you the full path of where you're standing." },
    ];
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
        tasks: tasksFor(v),
        hints: "counted", // "counted": allowed and reported; "off": no hints
        hintCost: 0, // points taken off per hint used
        minutes: null, // a time limit; the launcher can set one with --minutes
        reminder: "Type tasks to see the list · answer <n> <text> · hint <n> · submit when you're done",
        ending: ENDING,
      },
    };
  };
  make.variantFor = variantFor;
  make.storyFiles = Object.fromEntries(Object.entries(STORY_FILES).map(([id, [good, bad]]) => [id, { good, bad }]));

  (root.PacTerminusWorlds = root.PacTerminusWorlds || {})["foundations-final"] = make;
})(typeof window !== "undefined" ? window : globalThis);
