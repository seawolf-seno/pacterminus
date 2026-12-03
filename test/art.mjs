// Pictures: every room the quest starts with has one, every mapped room exists, and
// every scene draws (in both story states) without errors. Run: node test/art.mjs
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { Art, render } from "../tools/render-art.mjs";
const web = new URL("../web/", import.meta.url);
for (const f of ["engine.js", "world.js", "exam-foundations.js"]) (0, eval)(readFileSync(new URL(f, web), "utf8"));

const dirs = (node, path = "") => node.type !== "dir" ? [] :
  [path || "/", ...Object.entries(node.children).flatMap(([n, c]) => dirs(c, path + "/" + n))];

for (const [id, rooms] of Object.entries(Art.ROOMS)) {
  const world = globalThis.PacTerminusWorlds[id]();
  const all = dirs(world.fs);
  for (const path of Object.keys(rooms)) assert.ok(all.includes(path), `${id}: picture for missing room ${path}`);
  for (const name of Object.values(rooms)) assert.ok(Art.SCENES[name], `${id}: no scene ${name}`);
  if (id === "quest") for (const path of all) assert.ok(rooms[path], `quest room without a picture: ${path}`);
}
for (const name of Object.keys(Art.SCENES)) {
  for (const has of [() => false, () => true]) {
    const px = render(name, has);
    const colors = new Set();
    for (let i = 0; i < px.length; i += 3) colors.add((px[i] << 16) | (px[i + 1] << 8) | px[i + 2]);
    assert.ok(colors.size >= 5, `${name} looks blank (${colors.size} colors)`);
  }
}
// The engine announces rooms so the screen can draw them.
const g = globalThis.PacTerminus.createGame(globalThis.PacTerminusWorld, {});
assert.ok(g.begin().some((o) => o.room === "/main-campus/front-gate"));
assert.ok(g.run("cd ..").some((o) => o.room === "/main-campus"));
console.log(`OK: ${Object.keys(Art.SCENES).length} scenes draw; every quest room has a picture`);
