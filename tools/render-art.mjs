#!/usr/bin/env node
// Render every room picture to PNG, without a browser: node tools/render-art.mjs <out-dir>
// Writes one PNG per scene (4× size) and contact.png with all of them.
// Also exported for tests: render() returns the raw pixels.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { pathToFileURL } from "node:url";

(0, eval)(readFileSync(new URL("../web/art.js", import.meta.url), "utf8"));
export const Art = globalThis.PacTerminusArt;

// Draw a scene into a pixel buffer through a stand-in canvas context (fillStyle and
// fillRect are all the scenes use).
export function render(name, has = () => false) {
  const { W, H } = Art;
  const px = new Uint8Array(W * H * 3);
  let rgb = [0, 0, 0];
  const ctx = {
    set fillStyle(hex) { rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); },
    fillRect(x, y, w, h) {
      for (let j = Math.max(0, y); j < Math.min(H, y + h); j++)
        for (let i = Math.max(0, x); i < Math.min(W, x + w); i++) px.set(rgb, (j * W + i) * 3);
    },
  };
  Art.ROOMS.__render = { "/": name };
  Art.draw(ctx, "__render", "/", has);
  delete Art.ROOMS.__render;
  return px;
}

function png(w, h, rgb) {
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; Buffer.from(rgb.buffer, rgb.byteOffset + y * w * 3, w * 3).copy(raw, y * (w * 3 + 1) + 1); }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

function scale(px, w, h, k) {
  const out = new Uint8Array(w * k * h * k * 3);
  for (let y = 0; y < h * k; y++) for (let x = 0; x < w * k; x++) out.set(px.subarray(((y / k | 0) * w + (x / k | 0)) * 3, ((y / k | 0) * w + (x / k | 0)) * 3 + 3), (y * w * k + x) * 3);
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = process.argv[2] || "art-out";
  const hasAll = process.argv.includes("--after"); // draw rooms as they look late in the story
  mkdirSync(dir, { recursive: true });
  const { W, H } = Art, K = 4, names = Object.keys(Art.SCENES), cols = 3, gap = 2;
  const rows = Math.ceil(names.length / cols);
  const CW = cols * (W * 2 + gap), CH = rows * (H * 2 + gap);
  const sheet = new Uint8Array(CW * CH * 3).fill(40);
  names.forEach((name, n) => {
    const has = hasAll ? (x) => x !== "cardboard-boxes" : (x) => ["cardboard-boxes", "lunch.txt", "inbox"].includes(x);
    const px = render(name, has);
    writeFileSync(`${dir}/${name}.png`, png(W * K, H * K, scale(px, W, H, K)));
    const big = scale(px, W, H, 2), ox = (n % cols) * (W * 2 + gap), oy = Math.floor(n / cols) * (H * 2 + gap);
    for (let y = 0; y < H * 2; y++) sheet.set(big.subarray(y * W * 2 * 3, (y + 1) * W * 2 * 3), ((oy + y) * CW + ox) * 3);
  });
  writeFileSync(`${dir}/contact.png`, png(CW, CH, sheet));
  console.log(`Wrote ${names.length} scenes and contact.png to ${dir}`);
}
