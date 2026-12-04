// PacTerminus pictures: an 8-bit style scene for each room, drawn in code (works
// offline, nothing to download). Every scene is 96×54 pixels; the page scales it up
// without smoothing. Scenes are original drawings of our own rooms.
//
// A scene is a function (p, room): p is the painter below, and room.has(name) says
// whether something is in the room right now, so pictures can follow the story.
(function (root) {
  "use strict";
  const W = 96, H = 54;

  const PAL = {
    k: "#0b0e1a", K: "#22263a", c: "#4a4f63", e: "#8a93a6", E: "#c3cad6", w: "#e8eef4",
    n: "#003260", N: "#0e2340", d: "#1d4f86", s: "#7cc4ff", S: "#b9e2ff", a: "#2a7fb8",
    y: "#f2c14e", Y: "#fff1a8", o: "#e07a2f", r: "#c0392b", R: "#7d1f1a",
    b: "#6b3f22", t: "#b88a5a", T: "#e3c9a0", g: "#2f7a3c", l: "#8fd16a",
    p: "#8e5bb5", P: "#d98cc4", m: "#4a2c6a", f: "#e0ac80",
  };

  // 3×5 letters for signs: five rows of three, "#" is ink.
  const FONT = {};
  `A .#. #.# ### #.# #.#|B ##. #.# ##. #.# ##.|C .## #.. #.. #.. .##|D ##. #.# #.# #.# ##.
   E ### #.. ##. #.. ###|F ### #.. ##. #.. #..|G .## #.. #.# #.# .##|H #.# #.# ### #.# #.#
   I ### .#. .#. .#. ###|J ..# ..# ..# #.# .#.|K #.# #.# ##. #.# #.#|L #.. #.. #.. #.. ###
   M #.# ### ### #.# #.#|N ##. #.# #.# #.# #.#|O .#. #.# #.# #.# .#.|P ##. #.# ##. #.. #..
   Q .#. #.# #.# ##. .##|R ##. #.# ##. #.# #.#|S .## #.. .#. ..# ##.|T ### .#. .#. .#. .#.
   U #.# #.# #.# #.# ###|V #.# #.# #.# #.# .#.|W #.# #.# ### ### #.#|X #.# #.# .#. #.# #.#
   Y #.# #.# .#. .#. .#.|Z ### ..# .#. #.. ###|0 ### #.# #.# #.# ###|1 .#. ##. .#. .#. ###
   2 ##. ..# .#. #.. ###|3 ##. ..# .#. ..# ##.|4 #.# #.# ### ..# ..#|5 ### #.. ##. ..# ##.
   6 .## #.. ### #.# ###|7 ### ..# .#. .#. .#.|8 ### #.# ### #.# ###|9 ### #.# ### ..# ##.
   . ... ... ... ... .#.|- ... ... ### ... ...|! .#. .#. .#. ... .#.|? ##. ..# .#. ... .#.`
    .split(/[|\n]/).forEach((g) => { const [ch, ...rows] = g.trim().split(/\s+/); FONT[ch] = rows.join(""); });
  FONT[" "] = ".".repeat(15);

  function painter(ctx) {
    const fill = (x, y, w, h, c) => {
      x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
      if (w <= 0 || h <= 0) return;
      ctx.fillStyle = PAL[c] || c;
      ctx.fillRect(x, y, w, h);
    };
    const px = (x, y, c) => fill(x, y, 1, 1, c);
    // rows of palette letters; "." is see-through
    const sprite = (x, y, rows, scale = 1) => rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) if (row[i] !== ".") fill(x + i * scale, y + j * scale, scale, scale, row[i]);
    });
    const dither = (x, y, w, h, c1, c2) => {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px(x + i, y + j, (x + i + y + j) % 2 ? c2 : c1);
    };
    // horizontal bands of color with a dithered seam between each
    const bands = (y0, y1, colors) => {
      const bh = (y1 - y0) / colors.length;
      colors.forEach((c, i) => fill(0, y0 + i * bh, W, bh + 1, c));
      colors.forEach((c, i) => { if (i) dither(0, Math.round(y0 + i * bh) - 1, W, 2, colors[i - 1], c); });
    };
    const disc = (cx, cy, r, c) => {
      for (let y = -r; y <= r; y++) { const w = Math.floor(Math.sqrt(r * r - y * y)); fill(cx - w, cy + y, 2 * w + 1, 1, c); }
    };
    const ring = (cx, cy, r, c) => {
      for (let a = 0; a < 360; a += 4) px(cx + Math.round(r * Math.cos(a * Math.PI / 180)), cy + Math.round(r * Math.sin(a * Math.PI / 180)), c);
    };
    const line = (x0, y0, x1, y1, c) => {
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1;
      for (let i = 0; i <= n; i++) px(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), c);
    };
    // text in the 3×5 font; c can be a list of colors to cycle per letter
    const text = (x, y, str, c) => {
      [...str.toUpperCase()].forEach((ch, n) => {
        const g = FONT[ch] || FONT[" "];
        const col = Array.isArray(c) ? c[n % c.length] : c;
        for (let i = 0; i < 15; i++) if (g[i] === "#") px(x + n * 4 + (i % 3), y + Math.floor(i / 3), col);
      });
    };
    const textWidth = (str) => str.length * 4 - 1;
    const center = (y, str, c, x0 = 0, w = W) => text(x0 + Math.floor((w - textWidth(str)) / 2), y, str, c);
    const rand = (seed) => () => ((seed = (seed * 1103515245 + 12345) >>> 0) >>> 16) / 65536;

    // ---- shared bits ---------------------------------------------------------------
    const palm = (x, ground, h, trunk = "b", leaf = "g", hi = "l") => {
      for (let j = 0; j < h; j++) {
        const dx = Math.round(Math.sin((j / h) * 1.3) * 3);
        fill(x + dx, ground - j, 2, 1, j % 3 ? trunk : "t");
      }
      const cx = x + Math.round(Math.sin(1.3) * 3) + 1, cy = ground - h;
      for (const [dx, dy] of [[-1, -0.35], [1, -0.35], [-1, 0.25], [1, 0.25], [-0.45, -0.9], [0.5, -0.85], [-0.9, 0.7], [0.9, 0.7]]) {
        for (let t = 1; t <= 7; t++) px(cx + Math.round(dx * t), cy + Math.round(dy * t + (t * t) / 10), t % 2 ? leaf : hi);
      }
      if (trunk !== leaf) fill(cx - 1, cy, 2, 2, "b");
    };
    const cloud = (x, y) => { fill(x + 2, y, 8, 2, "w"); fill(x, y + 2, 14, 3, "w"); fill(x + 3, y + 5, 9, 1, "E"); };
    const kid = (x, y, shirt, hair = "b") => sprite(x, y, [`.${hair}.`, ".f.", `${shirt}${shirt}${shirt}`, `.${shirt}.`, ".n.", "n.n"]);
    const win = (x, y, w, h, glass = "s", frame = "w") => {
      fill(x - 1, y - 1, w + 2, h + 2, frame); fill(x, y, w, h, glass);
      fill(x, y, Math.max(1, Math.floor(w / 3)), 1, "S"); px(x, y + 1, "S");
    };
    const CUP = [
      "y.yyyyyyy.y", "y.yYyyyyy.y", "yyyYyyyyyyy", ".yyYyyyyyy.", "..yYyyyyy..", "...yyyyy...",
      "....yyy....", ".....y.....", ".....y.....", "...yyyyy...", "..bbbbbbb..", "..bbbbbbb..",
    ];
    const floorboards = (y, c1 = "b", c2 = "t") => {
      fill(0, y, W, H - y, c1);
      for (let j = y + 2; j < H; j += 3) fill(0, j, W, 1, "R");
      for (let j = y, k = 0; j < H; j += 3, k++) for (let i = (k * 7) % 16; i < W; i += 16) px(i, j + 1, c2);
    };
    const wall = (c, to = H) => fill(0, 0, W, to, c);

    return { W, H, fill, px, sprite, dither, bands, disc, ring, line, text, textWidth, center, rand,
      palm, cloud, kid, win, CUP, floorboards, wall };
  }

  // ---- PacTerminus quest scenes ---------------------------------------------------
  const SCENES = {
    sunsetCity(p) {
      p.bands(0, 34, ["m", "p", "P", "o", "y"]);
      p.disc(48, 34, 9, "Y");
      p.disc(48, 34, 7, "w");
      // skyline
      const r = p.rand(7);
      for (let x = 0; x < 34; x += 4) p.fill(x, 34 - (8 + Math.floor(r() * 14)), 4, 40, x % 8 ? "K" : "k");
      for (let x = 2; x < 34; x += 4) for (let y = 22; y < 33; y += 3) if (r() > 0.6) p.px(x, y, "y");
      // ocean
      p.bands(34, 54, ["a", "d", "n"]);
      for (let y = 36, w = 14; y < 52; y += 2, w -= 1.5) p.fill(48 - w / 2 + (y % 4), y, w, 1, y % 4 ? "Y" : "y");
      // pier and wheel
      p.fill(62, 31, 34, 2, "k");
      for (let x = 64; x < 96; x += 5) p.fill(x, 33, 1, 4, "k");
      p.ring(82, 21, 9, "k");
      for (let a = 0; a < 180; a += 30) {
        const dx = Math.round(9 * Math.cos(a * Math.PI / 180)), dy = Math.round(9 * Math.sin(a * Math.PI / 180));
        p.line(82 - dx, 21 - dy, 82 + dx, 21 + dy, "k");
      }
      p.line(78, 31, 82, 21, "k"); p.line(86, 31, 82, 21, "k");
      p.palm(40, 34, 18, "k", "k", "k");
      p.palm(58, 34, 13, "k", "k", "k");
      for (const [x, y] of [[20, 8], [27, 5], [70, 6]]) p.sprite(x, y, ["k...k", ".k.k."]);
    },

    mainCampus(p) {
      p.bands(0, 38, ["s", "S"]);
      p.cloud(6, 4); p.cloud(66, 7);
      p.fill(8, 9, 80, 3, "R"); p.dither(8, 11, 80, 1, "R", "r");
      p.fill(10, 12, 76, 26, "T");
      for (const x of [13, 22, 66, 75]) for (const y of [15, 26]) p.win(x, y, 7, 6);
      p.fill(30, 14, 36, 8, "n"); p.fill(30, 21, 36, 1, "y");
      p.center(16, "PACIFICA", "y", 30, 36);
      p.fill(41, 25, 14, 13, "w"); p.fill(43, 27, 10, 11, "n"); p.fill(48, 27, 1, 11, "d"); p.px(47, 32, "y"); p.px(50, 32, "y");
      p.fill(0, 38, 96, 16, "E");
      for (let x = 0; x < 96; x += 8) p.fill(x, 38, 1, 16, "e");
      for (let y = 42; y < 54; y += 5) p.fill(0, y, 96, 1, "e");
      p.fill(0, 38, 96, 1, "g");
      // tables with umbrellas
      for (const [x, c] of [[18, "y"], [66, "a"]]) {
        p.sprite(x, 36, [`...${c}${c}${c}${c}${c}...`, `.${c}${c}${c}${c}${c}${c}${c}${c}${c}.`, `${c}${c}${c}${c}${c}${c}${c}${c}${c}${c}${c}`]);
        p.fill(x + 5, 39, 1, 6, "c"); p.fill(x + 2, 45, 7, 1, "w"); p.fill(x + 3, 46, 1, 3, "c"); p.fill(x + 7, 46, 1, 3, "c");
      }
      p.kid(32, 43, "a"); p.kid(36, 44, "y", "k"); p.kid(58, 42, "n", "y"); p.kid(80, 45, "r");
      p.palm(2, 44, 30); p.palm(88, 44, 28);
    },

    frontGate(p) {
      p.bands(0, 40, ["s", "S"]);
      p.cloud(40, 3);
      p.fill(24, 26, 48, 14, "T"); for (const x of [28, 40, 52, 62]) p.win(x, 30, 5, 5);
      p.fill(0, 40, 96, 7, "g"); p.dither(0, 40, 96, 1, "g", "l");
      p.fill(34, 40, 28, 7, "E");
      for (const x of [12, 76]) { p.fill(x, 12, 8, 34, "T"); p.fill(x - 1, 10, 10, 3, "w"); p.fill(x + 6, 13, 2, 33, "t"); }
      p.fill(20, 8, 56, 10, "n"); p.fill(20, 8, 56, 1, "y"); p.fill(20, 17, 56, 1, "y");
      p.center(11, "PACIFICA", "y", 20, 56);
      // the gate: left half shut, right half swung open
      for (let x = 21; x < 47; x += 3) p.fill(x, 19, 1, 27, "k");
      p.fill(20, 22, 27, 1, "k"); p.fill(20, 42, 27, 1, "k");
      for (let x = 70; x < 76; x += 2) p.fill(x, 19, 1, 27, "k");
      p.fill(69, 22, 7, 1, "k"); p.fill(69, 42, 7, 1, "k");
      p.fill(0, 46, 96, 4, "E"); p.fill(0, 49, 96, 1, "c");
      p.fill(0, 50, 96, 4, "K"); for (let x = 2; x < 96; x += 10) p.fill(x, 52, 5, 1, "y");
      p.palm(3, 46, 32); p.palm(88, 46, 30);
      p.kid(54, 39, "y");
    },

    backpack(p, room) {
      p.wall("N"); p.dither(0, 0, 96, 40, "N", "n");
      p.floorboards(42);
      if (room.has("retreat-map.txt")) {
        p.fill(36, 4, 12, 9, "Y"); p.fill(38, 6, 6, 1, "t"); p.fill(38, 8, 8, 1, "t"); p.sprite(44, 5, ["r.r", ".r.", "r.r"]);
      }
      if (room.has("questions")) { p.fill(50, 3, 9, 10, "p"); p.fill(51, 4, 7, 1, "P"); p.text(52, 6, "?", "w"); p.fill(52, 6, 3, 5, "p"); p.sprite(52, 6, ["ww.", "..w", ".w.", "...", ".w."]); }
      // bag
      p.fill(33, 9, 24, 3, "n"); p.fill(30, 11, 30, 36, "n"); p.fill(31, 10, 28, 1, "n");
      p.fill(42, 6, 6, 1, "K"); p.fill(41, 6, 1, 4, "K"); p.fill(48, 6, 1, 4, "K");
      p.fill(30, 11, 3, 36, "d"); p.fill(57, 11, 3, 36, "N");
      p.fill(31, 18, 28, 1, "y");
      p.fill(34, 27, 22, 16, "d"); p.fill(34, 27, 22, 1, "y"); p.fill(36, 31, 18, 10, "n");
      p.center(34, "PC", "y", 34, 22);
      p.fill(30, 46, 30, 1, "K");
      // lunch
      if (room.has("lunch.txt")) {
        p.sprite(66, 38, [
          "...TTTT....", "..TTTTTTT..", ".llllllllll", "PPPPPPPPPPP", "rrrrrrrrrr.", "TTTTTTTTTTT", "TTTTTTTTTT.",
        ]);
        p.disc(80, 35, 4, "r"); p.px(78, 33, "P"); p.fill(80, 29, 1, 2, "b"); p.sprite(81, 28, ["gg", ".g"]);
      }
    },

    frontOffice(p, room) {
      p.wall("T", 34); p.fill(0, 34, 96, 12, "b"); p.fill(0, 34, 96, 1, "t");
      p.fill(0, 46, 96, 8, "E"); p.dither(0, 46, 96, 1, "E", "e");
      p.win(6, 5, 22, 16); p.fill(16, 5, 1, 16, "w"); p.fill(6, 12, 22, 1, "w"); p.cloud(8, 7);
      p.disc(46, 10, 4, "w"); p.ring(46, 10, 4, "k"); p.fill(46, 7, 1, 3, "k"); p.fill(46, 10, 3, 1, "k");
      // door with name plate
      p.fill(72, 8, 18, 38, "R"); p.fill(73, 9, 16, 37, "b"); p.fill(76, 12, 10, 8, "S"); p.fill(76, 23, 10, 2, "y"); p.px(87, 30, "y");
      // desk
      p.fill(8, 30, 52, 3, "t"); p.fill(10, 33, 48, 13, "b"); p.fill(12, 35, 20, 4, "R"); p.fill(36, 35, 20, 4, "R");
      p.px(22, 37, "y"); p.px(46, 37, "y");
      p.sprite(12, 26, ["..kkkkk", ".kk...k", "kkkkkk.", "kcccck.", "kkkkkk."]);
      p.fill(24, 28, 9, 2, "w"); p.fill(24, 28, 9, 1, "E");
      if (room.has("retreat-map.txt")) { p.fill(35, 27, 9, 3, "Y"); p.sprite(40, 27, ["r.r", ".r.", "r.r"]); }
      if (room.has("pacifica-cup")) { p.disc(52, 18, 9, "Y"); p.sprite(47, 17, p.CUP); p.px(46, 15, "w"); p.px(58, 19, "w"); }
      // plant
      p.fill(63, 38, 6, 8, "o"); p.fill(62, 37, 8, 2, "o");
      p.sprite(60, 27, ["..g.g...", ".glg.g.g", "g.glglg.", ".gglgg..", "..ggl.g.", "...gg...", "...g...."]);
      // a granola bar, as promised
      p.fill(14, 29, 5, 1, "y");
    },

    chapel(p) {
      p.wall("T", 38); p.dither(0, 0, 96, 3, "b", "T");
      for (const x of [10, 74]) {
        p.fill(x - 1, 6, 14, 26, "k");
        const glass = ["r", "y", "a", "g", "p", "s", "o"];
        for (let j = 0; j < 8; j++) for (let i = 0; i < 4; i++) p.fill(x + i * 3, 9 + j * 3, 2, 2, glass[(i + j * 2 + x) % glass.length]);
        p.fill(x + 2, 7, 8, 2, "y"); p.fill(x + 4, 6, 4, 1, "y");
      }
      p.dither(28, 4, 40, 28, "T", "Y");
      p.fill(46, 6, 4, 26, "b"); p.fill(38, 12, 20, 4, "b"); p.fill(47, 6, 1, 26, "t"); p.fill(38, 12, 20, 1, "t");
      p.fill(26, 32, 44, 4, "b"); p.fill(26, 32, 44, 1, "t");
      p.fill(0, 36, 96, 18, "R"); p.dither(0, 36, 96, 18, "R", "b");
      p.fill(42, 36, 12, 18, "r");
      for (const y of [38, 43, 48]) for (const x of [4, 54]) { p.fill(x, y, 38, 2, "t"); p.fill(x, y + 2, 38, 2, "b"); }
      // a guitar stand and a mic for the worship team
      p.sprite(30, 24, ["..b..", "..b..", ".ooo.", "ooooo", "oo.oo", ".ooo.", "..b.."]);
      p.fill(64, 22, 1, 10, "k"); p.sprite(63, 20, ["kkk", "kkk"]); p.fill(62, 31, 5, 1, "k");
    },

    library(p, room) {
      p.wall("T", 46); p.floorboards(46);
      const r = p.rand(42);
      const books = ["r", "a", "g", "y", "p", "n", "o", "R", "d"];
      for (const x0 of [2, 64]) {
        p.fill(x0, 2, 30, 44, "b");
        for (let y = 4; y < 44; y += 10) {
          p.fill(x0 + 2, y, 26, 8, "R");
          for (let x = x0 + 2; x < x0 + 28;) {
            const w = 1 + Math.floor(r() * 2), h = 5 + Math.floor(r() * 3);
            p.fill(x, y + 8 - h, w, h, books[Math.floor(r() * books.length)]);
            x += w + (r() > 0.85 ? 1 : 0);
          }
          p.fill(x0, y + 8, 30, 2, "t");
        }
      }
      p.win(38, 3, 20, 15, "S"); p.fill(47, 3, 1, 15, "w"); p.fill(38, 10, 20, 1, "w");
      p.dither(40, 18, 16, 10, "T", "Y");
      // trophy shelf with the empty spot
      p.fill(36, 29, 24, 2, "b");
      p.sprite(38, 23, ["y.y.y", "yyyyy", ".yyy.", "..y..", ".bbb."]);
      p.sprite(53, 23, ["y.y.y", "yyyyy", ".yyy.", "..y..", ".bbb."]);
      if (!room.has("pacifica-cup")) { p.sprite(44, 22, ["e.....e", ".......", "e.....e"]); p.fill(45, 28, 5, 1, "e"); }
      // book cart
      p.fill(38, 40, 20, 5, "c"); p.fill(39, 41, 18, 1, "e");
      for (const [x, c] of [[40, "r"], [42, "a"], [44, "g"], [47, "y"], [49, "p"], [52, "o"]]) p.fill(x, 36, 2, 4, c);
      p.px(40, 46, "k"); p.px(55, 46, "k");
    },

    philosophy(p) {
      p.wall("S", 36); p.fill(0, 30, 96, 6, "n"); p.fill(0, 30, 96, 1, "y");
      p.fill(22, 3, 40, 10, "n"); p.fill(22, 3, 40, 1, "y"); p.fill(22, 12, 40, 1, "y");
      p.center(6, "THINK WELL", "w", 22, 40);
      p.fill(0, 36, 96, 18, "t"); p.dither(0, 36, 96, 2, "E", "t");
      // shelf and Socrates (in sunglasses)
      p.fill(64, 28, 30, 2, "b");
      p.sprite(69, 2, [
        "..EEEEEE..", ".EwEEEEEE.", ".kkkkkkkk.", ".kkk.Ekkk.", ".EEEEEEEE.", ".EEEwwEEE.",
        ".eEEEEEEe.", "..eeeeee..", "..eeeeee..", "...eeee...", "..EEEEEE..", ".EEEEEEEE.", "bbbbbbbbbb",
      ], 2);
      p.fill(4, 16, 14, 14, "b"); for (const [x, c] of [[5, "r"], [7, "a"], [9, "y"], [11, "g"], [14, "p"]]) p.fill(x, 18, 2, 5, c);
      for (const [x, c] of [[5, "n"], [8, "o"], [10, "R"], [13, "d"]]) p.fill(x, 25, 2, 4, c);
      // chairs in a circle on a rug
      for (let y = -8; y <= 8; y++) { const w = Math.floor(30 * Math.sqrt(1 - (y * y) / 64)); p.fill(48 - w, 45 + y * 0.8, 2 * w, 1, "R"); }
      const chairs = 9;
      const spots = [];
      for (let i = 0; i < chairs; i++) {
        const a = (i / chairs) * Math.PI * 2;
        spots.push([48 + Math.round(26 * Math.cos(a)), 44 + Math.round(6 * Math.sin(a))]);
      }
      spots.sort((u, v) => u[1] - v[1]).forEach(([x, y]) => p.sprite(x - 2, y - 5, ["aaaa.", "aaaa.", "a..a.", "aaaaa", "a...a", "a...a"]));
    },

    stemLab(p) {
      p.wall("E", 34);
      p.fill(12, 3, 70, 24, "c"); p.fill(13, 4, 68, 22, "w");
      p.center(8, "ENGINEERING", ["r", "a", "g"], 13, 68);
      p.center(16, "WEEK", ["g", "r", "a"], 13, 68);
      p.fill(30, 26, 36, 1, "e"); p.fill(33, 25, 3, 1, "r"); p.fill(38, 25, 3, 1, "a"); p.fill(43, 25, 3, 1, "g");
      for (const y of [6, 14, 22]) { p.fill(86, y, 1, 2, "c"); p.sprite(84, y + 2, ["yyyyy", "ySySy", ".y.y."]); }
      p.fill(2, 34, 92, 3, "E"); p.fill(2, 37, 92, 9, "K");
      for (const x of [4, 26, 48, 70]) { p.fill(x, 38, 20, 7, "c"); p.fill(x + 9, 41, 2, 1, "e"); }
      p.fill(0, 46, 96, 8, "e"); p.dither(0, 46, 96, 8, "e", "E");
      p.sprite(38, 26, [
        "......aaaa......", "....aaSSSaa.....", "..aaaaaaaaaaaaa.", ".aaayyyaaaaaaaaa", "aaaaaaaaaaaaaaaa", ".kk........kk...", ".kk........kk...",
      ]);
      p.sprite(14, 27, ["S.S", "S.S", "S.S", "SlS", "lll", "lll", "SSS"]);
      p.sprite(20, 29, [".S.", ".S.", "SPS", "PPP", "SSS"]);
      p.sprite(68, 28, ["kk...", "k.kk.", "kkkkk", "k...k", "kkkkk", "kkkkk"]);
    },

    wilshire(p) {
      p.bands(0, 40, ["s", "S"]);
      p.cloud(50, 4);
      const r = p.rand(3);
      for (let x = 40; x < 96; x += 9) { const h = 12 + Math.floor(r() * 14); p.fill(x, 40 - h, 8, h, x % 2 ? "E" : "e"); for (let y = 42 - h; y < 38; y += 3) p.fill(x + 2, y, 4, 1, "S"); }
      p.fill(2, 14, 36, 26, "T");
      p.fill(8, 16, 24, 5, "n"); p.center(16, "CAFE", "y", 8, 24);
      for (let x = 0; x < 40; x += 4) { p.fill(x, 22, 2, 4, "r"); p.fill(x + 2, 22, 2, 4, "w"); p.px(x + 1, 26, "r"); p.px(x + 3, 26, "w"); }
      p.win(6, 29, 12, 9, "S", "b"); p.fill(24, 28, 7, 12, "b"); p.px(29, 34, "y");
      p.fill(0, 40, 96, 4, "E"); p.fill(0, 43, 96, 1, "c");
      p.fill(0, 44, 96, 10, "K");
      for (let x = 2; x < 96; x += 10) if (x < 50 || x > 80) p.fill(x, 48, 5, 1, "y");
      for (let x = 54; x < 80; x += 4) p.fill(x, 44, 2, 10, "w");
      const car = (x, y, c) => p.sprite(x, y, [`...${c}${c}${c}${c}${c}${c}.....`, `..${c}SS${c}${c}SS${c}....`, `${c}${c}${c}${c}${c}${c}${c}${c}${c}${c}${c}${c}${c}.`, `${c}${c}${c}${c}${c}${c}${c}${c}${c}${c}${c}${c}${c}${c}`, ".kk.......kk..", ".kk.......kk.."]);
      car(18, 44, "r"); car(82, 47, "y");
      p.palm(42, 41, 28); p.palm(90, 41, 24);
      p.kid(60, 34, "n"); p.kid(64, 35, "y", "k"); p.kid(68, 34, "a", "y");
    },

    seawolfCampus(p) {
      p.bands(0, 40, ["s", "S"]);
      p.cloud(70, 3);
      p.fill(8, 12, 80, 28, "c"); p.fill(8, 12, 80, 2, "e");
      for (let x = 12; x < 84; x += 8) for (const y of [16, 27]) { p.fill(x, y, 6, 8, "d"); p.fill(x, y, 2, 8, "s"); }
      p.fill(26, 2, 44, 10, "n"); p.fill(26, 2, 44, 1, "y"); p.fill(26, 11, 44, 1, "y");
      p.center(5, "SEAWOLF", "y", 26, 44);
      p.fill(40, 24, 16, 16, "n"); p.fill(41, 25, 14, 15, "d"); p.fill(48, 25, 1, 15, "n");
      p.sprite(43, 15, ["y.......y", "yy.....yy", "yyyyyyyyy", "ykyyyyyky", "yyyyyyyyy", ".yyyyyyy.", "..yykyy..", "...yyy..."]);
      p.fill(0, 40, 96, 14, "E"); for (let x = 0; x < 96; x += 6) p.fill(x, 40, 1, 14, "e");
      p.fill(0, 40, 96, 1, "g");
      p.kid(20, 44, "y"); p.kid(28, 45, "n", "k"); p.kid(70, 43, "r", "y");
      p.palm(2, 46, 30); p.palm(90, 46, 26);
    },

    commons(p) {
      p.wall("S", 36); p.dither(0, 34, 96, 2, "S", "E");
      p.fill(12, 3, 72, 10, "n"); p.fill(12, 3, 72, 1, "y"); p.fill(12, 12, 72, 1, "y");
      p.center(6, "SPIRIT WEEK", "y", 12, 72);
      for (let x = 4, k = 0; x < 92; x += 6, k++) p.sprite(x, 15, k % 2 ? ["wwwww", ".www.", "..w.."] : ["yyyyy", ".yyy.", "..y.."]);
      p.line(2, 14, 94, 14, "k");
      p.fill(5, 21, 15, 12, "y"); p.center(23, "ASG", "n", 5, 15); p.fill(8, 29, 9, 1, "n"); p.fill(8, 31, 6, 1, "n");
      p.fill(76, 21, 15, 12, "p"); p.center(23, "MMM", "w", 76, 15); p.fill(80, 29, 7, 3, "k"); p.px(83, 30, "y");
      p.fill(0, 36, 96, 18, "E");
      for (let y = 36; y < 54; y += 3) for (let x = (y % 6 ? 0 : 3); x < 96; x += 6) p.fill(x, y, 3, 3, "w");
      for (const x of [16, 44, 72]) {
        p.fill(x, 39, 14, 3, "w"); p.fill(x, 41, 14, 1, "e"); p.fill(x + 6, 42, 2, 7, "c");
        p.fill(x - 3, 44, 3, 1, "a"); p.fill(x - 2, 45, 1, 4, "c"); p.fill(x + 14, 44, 3, 1, "a"); p.fill(x + 15, 45, 1, 4, "c");
      }
      p.kid(30, 39, "y", "k"); p.kid(60, 38, "n");
    },

    artStudio(p, room) {
      p.wall("w", 40);
      const r = p.rand(11);
      const paint = ["r", "y", "a", "g", "p", "o", "P"];
      for (let i = 0; i < 60; i++) p.px(Math.floor(r() * 96), Math.floor(r() * 40), paint[i % paint.length]);
      p.fill(0, 40, 96, 14, "E");
      for (let i = 0; i < 30; i++) p.fill(Math.floor(r() * 96), 40 + Math.floor(r() * 14), 2, 1, paint[i % paint.length]);
      // easel with a wave painting
      p.line(8, 46, 16, 10, "b"); p.line(26, 46, 18, 10, "b"); p.line(17, 10, 17, 46, "b");
      p.fill(8, 14, 20, 15, "w"); p.fill(9, 15, 18, 13, "S");
      p.fill(9, 22, 18, 6, "a"); p.sprite(10, 19, [".ww....ww...", "wa.w..wa.w..", "aaaawaaaaaw."]);
      p.fill(8, 29, 20, 1, "b");
      // i.Sight set: a cardboard lighthouse
      p.fill(38, 6, 12, 4, "k"); p.fill(40, 4, 8, 2, "R"); p.fill(40, 7, 8, 2, "Y");
      for (let y = 10; y < 40; y++) { const w = 8 + Math.floor((y - 10) / 5); p.fill(44 - w / 2, y, w, 1, Math.floor((y - 10) / 6) % 2 ? "w" : "r"); }
      p.fill(34, 38, 22, 4, "a"); p.sprite(34, 35, ["...ww.....ww....ww...", ".wwaaw...waaw..waaw..", "waaaaaw.waaaawwaaaaw."]);
      p.sprite(54, 28, ["e.e.e.e", ".......", "e.....e", ".......", "e.e.e.e"]);
      p.text(56, 22, "CUP", "e");
      // closet door, blocked by boxes until they're gone
      p.fill(70, 8, 20, 38, "R"); p.fill(71, 9, 18, 37, "b"); p.px(87, 28, "y");
      if (room.has("cardboard-boxes")) {
        for (const [x, y, w, h] of [[66, 36, 14, 10], [80, 34, 13, 12], [68, 26, 12, 10], [80, 24, 11, 10], [72, 16, 13, 10]]) {
          p.fill(x, y, w, h, "t"); p.fill(x, y, w, 1, "T"); p.fill(x + Math.floor(w / 2), y, 1, 3, "b"); p.fill(x, y + h - 1, w, 1, "b");
        }
      } else {
        p.fill(71, 9, 10, 37, "k"); p.fill(81, 9, 8, 37, "b"); p.dither(72, 30, 8, 16, "k", "Y");
      }
      p.sprite(58, 10, ["..kk", "..kk", "..k.", "..k.", "kkk.", "kkk."]);
    },

    storageCloset(p, room) {
      p.wall("k"); p.dither(0, 0, 96, 54, "k", "K");
      p.fill(0, 46, 96, 8, "K");
      p.fill(4, 14, 26, 2, "c"); p.fill(4, 30, 26, 2, "c");
      for (const [x, y, c] of [[6, 9, "r"], [13, 9, "a"], [20, 9, "y"], [6, 25, "g"], [14, 25, "w"], [22, 25, "p"]]) {
        p.fill(x, y, 6, 5, c); p.fill(x, y, 6, 1, "e"); p.fill(x + 2, y + 2, 2, 1, "k");
      }
      p.ring(16, 42, 5, "o"); p.ring(16, 42, 3, "o"); p.line(21, 42, 34, 47, "o");
      // spotlight and its beam
      p.sprite(70, 2, ["..cccccc", ".cceeeec", "cceYYYec", "cceYYYec", ".cceeeec", "..cccccc"]);
      for (let y = 8; y < 47; y++) {
        const w = 4 + (y - 8) * 0.7;
        for (let x = Math.round(72 - w / 2 - (y - 8) * 0.5); x < 72 + w / 2 - (y - 8) * 0.5; x++) if ((x + y) % 2) p.px(x, y, y % 3 ? "c" : "e");
      }
      p.fill(38, 46, 30, 2, "e");
      if (room.has("pacifica-cup")) {
        p.sprite(42, 22, p.CUP, 2);
        for (const [x, y] of [[40, 20], [66, 26], [44, 44], [62, 18]]) p.sprite(x, y, [".w.", "wYw", ".w."]);
      }
    },

    pier(p) {
      p.bands(0, 30, ["s", "S"]);
      p.disc(14, 8, 5, "Y"); p.disc(14, 8, 3, "w");
      for (const [x, y] of [[30, 6], [38, 10], [24, 14]]) p.sprite(x, y, ["w...w", ".w.w."]);
      p.bands(30, 54, ["a", "d"]);
      const r = p.rand(5);
      for (let i = 0; i < 26; i++) p.fill(Math.floor(r() * 60), 32 + Math.floor(r() * 22), 3, 1, "S");
      p.fill(0, 44, 26, 10, "T"); p.dither(0, 43, 26, 2, "a", "T");
      p.fill(34, 32, 62, 3, "b"); p.fill(34, 32, 62, 1, "t");
      for (let x = 36; x < 96; x += 6) p.fill(x, 35, 2, 19, "b");
      // Ferris wheel
      const cx = 74, cy = 16, rr = 12;
      p.line(cx - 8, 32, cx, cy, "e"); p.line(cx + 8, 32, cx, cy, "e");
      for (let a = 0; a < 180; a += 30) {
        const dx = Math.round(rr * Math.cos(a * Math.PI / 180)), dy = Math.round(rr * Math.sin(a * Math.PI / 180));
        p.line(cx - dx, cy - dy, cx + dx, cy + dy, "w");
      }
      p.ring(cx, cy, rr, "r"); p.ring(cx, cy, rr - 1, "y");
      const cars = ["r", "y", "a", "g", "p", "o", "w", "P"];
      cars.forEach((c, i) => { const a = (i / cars.length) * Math.PI * 2; p.fill(cx + Math.round(rr * Math.cos(a)) - 1, cy + Math.round(rr * Math.sin(a)), 3, 2, c); });
      p.disc(cx, cy, 1, "w");
      p.fill(40, 26, 8, 6, "r"); p.fill(39, 25, 10, 1, "w"); p.fill(42, 28, 3, 4, "Y");
    },

    // ---- exam scenes ---------------------------------------------------------------
    wolfPost(p) {
      p.wall("n"); p.dither(0, 0, 96, 54, "n", "N");
      p.fill(16, 3, 64, 48, "w"); p.fill(18, 5, 64, 48, "e"); p.fill(16, 3, 62, 46, "w");
      p.center(6, "THE WOLF POST", "k", 16, 62);
      p.fill(19, 12, 56, 1, "k"); p.fill(19, 14, 56, 1, "k");
      p.fill(19, 17, 26, 3, "k"); p.fill(19, 22, 26, 14, "a"); p.disc(32, 29, 4, "y"); p.fill(19, 32, 26, 4, "d");
      for (let y = 17; y < 46; y += 2) p.fill(49, y, y % 4 ? 26 : 22, 1, "e");
      for (let y = 38; y < 46; y += 2) p.fill(19, y, y % 4 ? 26 : 20, 1, "e");
    },

    newsroom(p, room) {
      p.wall("E", 36); p.fill(0, 36, 96, 18, "c"); p.dither(0, 36, 96, 1, "E", "c");
      p.fill(28, 3, 40, 9, "r"); p.center(5, "PRINT DAY", "w", 28, 40);
      p.disc(82, 9, 5, "w"); p.ring(82, 9, 5, "k"); p.fill(82, 5, 1, 4, "k"); p.fill(82, 9, 3, 1, "k");
      for (const x of [6, 50]) {
        p.fill(x, 30, 40, 3, "t"); p.fill(x + 2, 33, 2, 13, "b"); p.fill(x + 36, 33, 2, 13, "b");
        p.fill(x + 6, 16, 18, 12, "k"); p.fill(x + 7, 17, 16, 10, "d"); p.fill(x + 8, 18, 10, 1, "s"); p.fill(x + 8, 20, 12, 1, "s"); p.fill(x + 8, 22, 7, 1, "s");
        p.fill(x + 14, 28, 2, 2, "k"); p.fill(x + 10, 29, 10, 1, "k");
        p.fill(x + 27, 26, 9, 4, "w"); p.fill(x + 28, 24, 9, 3, "E"); p.fill(x + 29, 22, 8, 2, "w");
      }
      p.fill(46, 26, 4, 4, "w"); p.fill(47, 25, 2, 1, "b");
      p.fill(88, 38, 6, 8, "o"); p.sprite(86, 30, ["..t.b...", ".t.t.b..", "b.tbt...", ".bttb...", "..tb...."]);
      if (room.has("inbox")) { p.fill(4, 44, 12, 6, "y"); p.fill(5, 42, 10, 2, "w"); p.fill(6, 40, 9, 2, "E"); p.fill(4, 39, 8, 1, "w"); }
    },

    archive(p) {
      p.wall("K"); p.dither(0, 0, 96, 46, "K", "c");
      p.fill(0, 46, 96, 8, "c");
      for (const x of [6, 26]) {
        p.fill(x, 8, 16, 38, "e"); p.fill(x, 8, 16, 1, "E");
        for (let y = 10; y < 44; y += 9) { p.fill(x + 1, y, 14, 7, "E"); p.fill(x + 5, y + 2, 6, 1, "c"); p.fill(x + 6, y + 4, 4, 1, "k"); }
      }
      for (const [x, y, label] of [[52, 34, "2024"], [72, 34, "2025"], [60, 22, "OLD"]]) {
        p.fill(x, y, 20, 12, "t"); p.fill(x, y, 20, 1, "T"); p.fill(x + 3, y + 4, 14, 6, "T"); p.center(y + 5, label, "k", x, 20);
      }
      // a cobweb in the corner
      for (const [x, y] of [[78, 0], [95, 17], [83, 12]]) p.line(95, 0, x, y, "e");
      for (const k of [5, 10]) { p.line(95 - k * 1.6, 0, 95 - k * 1.1, k * 0.8, "e"); p.line(95 - k * 1.1, k * 0.8, 95, k * 1.6, "e"); }
    },

    printShop(p, room) {
      p.wall("e", 38); p.fill(0, 38, 96, 16, "c");
      p.fill(14, 14, 68, 28, "E"); p.fill(14, 14, 68, 2, "w"); p.fill(14, 40, 68, 2, "K");
      p.fill(20, 18, 24, 10, "k"); p.text(22, 21, room.has("issue-final.txt") ? "PRINT" : "READY", "l");
      for (const [x, c] of [[50, "g"], [56, "y"], [62, "r"]]) p.disc(x, 22, 2, c);
      p.fill(20, 32, 56, 3, "K");
      if (room.has("issue-final.txt")) {
        for (let k = 0; k < 4; k++) { p.fill(30 + k, 36 - k * 2, 36, 2, "w"); p.fill(32 + k, 36 - k * 2, 30, 1, "E"); }
        p.fill(28, 42, 40, 6, "w"); p.fill(30, 43, 20, 1, "k"); p.fill(30, 45, 30, 1, "e");
      }
      p.sprite(4, 26, ["kkk", "kek", "kkk", ".k.", ".k."]);
    },
  };

  // Which scene goes with which room, per world.
  const ROOMS = {
    quest: {
      "/": "sunsetCity",
      "/main-campus": "mainCampus",
      "/main-campus/front-gate": "frontGate",
      "/main-campus/front-gate/backpack": "backpack",
      "/main-campus/front-office": "frontOffice",
      "/main-campus/chapel": "chapel",
      "/main-campus/library": "library",
      "/main-campus/philosophy-theology": "philosophy",
      "/main-campus/stem-lab": "stemLab",
      "/wilshire-blvd": "wilshire",
      "/seawolf-campus": "seawolfCampus",
      "/seawolf-campus/commons": "commons",
      "/seawolf-campus/art-studio": "artStudio",
      "/seawolf-campus/art-studio/storage-closet": "storageCloset",
      "/pier": "pier",
    },
    "foundations-final": {
      "/": "sunsetCity",
      "/wolf-post": "wolfPost",
      "/wolf-post/newsroom": "newsroom",
      "/wolf-post/archive": "archive",
      "/main-campus": "mainCampus",
      "/main-campus/library": "library",
      "/seawolf-campus": "seawolfCampus",
      "/seawolf-campus/print-shop": "printShop",
    },
  };

  // Draw a room's picture into a 2D context. Returns false when the room has none.
  function draw(ctx, worldId, path, has = () => false) {
    // an exam kept elsewhere (a private repo) can map its rooms to scenes: PacTerminusArtRooms[worldId]
    const name = (ROOMS[worldId] || (root.PacTerminusArtRooms || {})[worldId] || {})[path];
    if (!name) return false;
    SCENES[name](painter(ctx), { path, has });
    return true;
  }

  root.PacTerminusArt = { W, H, ROOMS, SCENES, draw, PAL };
})(typeof window !== "undefined" ? window : globalThis);
