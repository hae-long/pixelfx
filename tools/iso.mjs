#!/usr/bin/env node
// Look at quarter-view effects on Wildgrave's trial scene, and check that the quarter view is still right.
//
//   node tools/iso.mjs look holy/heal-aoe             .look/holy/heal-aoe/: side view next to quarter view, PNG and GIF
//   node tools/iso.mjs look melee/sword-slash           and every direction on one picture
//   node tools/iso.mjs verify                         the projection, every effect in src/iso, and the side view untouched
//
// look: --dirs 1|8|16 (the effect's own number otherwise) --as stand|aim|along --out DIR --zoom N --opts JSON (quarter view) --t S (the moment to show)
//       --at X,Y,H (where the effect sits, ahead of, to the right of and above the feet) --no-body --no-grid --name NAME
// verify: --base main (what the side view must still equal) --quick (skip the side view)
//
// Sheets for the game come from tools/render.mjs --view iso. The scene is read from the Wildgrave repository.

import { join } from "node:path";
import { existsSync } from "node:fs";
import { viewOf } from "../src/core/index.js";
import { ROOT, FX_DIR, loadEffect, renderFrames, canvas, upscale, save, writeVideo } from "./lib/fxlib.mjs";
import { isoIds, loadIso, renderIso } from "./lib/isolib.mjs";
import { onScene, hasWildgrave } from "./lib/wildgrave.mjs";
import { verify } from "./lib/isoverify.mjs";

const args = process.argv.slice(2), flags = {}, words = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (!a.startsWith("--")) words.push(a);
  else if (["no-body", "no-grid", "quick"].includes(a.slice(2))) flags[a.slice(2)] = true;
  else flags[a.slice(2)] = args[++i];
}
const [command, ...ids] = words;

const PAD = 8, HEAD = 18, INK = [17, 18, 26, 255];
/** Pictures in a grid with a line of text over each. */
function board(cells, cols, zoom) {
  const w = Math.max(...cells.map((c) => c.w)) * zoom, h = Math.max(...cells.map((c) => c.h)) * zoom, lines = Math.ceil(cells.length / cols);
  const img = canvas(PAD + cols * (w + PAD), PAD + lines * (h + HEAD + PAD), INK);
  cells.forEach((c, i) => {
    const x = PAD + (i % cols) * (w + PAD), y = PAD + Math.floor(i / cols) * (h + HEAD + PAD);
    img.text(c.text.toUpperCase(), x, y + 2, 2);
    img.paste(upscale(c.data, c.w, c.h, zoom), c.w * zoom, c.h * zoom, x, y + HEAD);
  });
  return img;
}

async function look(id) {
  const fx = await loadIso(id, flags.as), zoom = +(flags.zoom ?? 2), at = (flags.at ?? "0,0,0").split(",").map(Number);
  const r = renderIso(fx, { dirs: flags.dirs && +flags.dirs, layers: true, options: flags.opts ? JSON.parse(flags.opts) : undefined });
  if (r.spill) console.error(`${id}  ${r.spill} px fell outside iso.size: grow it`);
  // room for the effect wherever its direction puts it, and for the knight
  const box = [80, 100, 80, 30];
  for (const d of r.dirs) {
    const [a, b, c] = viewOf(d).at(...at), sx = a, sy = b * 0.5 - c * 0.87;
    box[0] = Math.max(box[0], r.pivot[0] - sx); box[1] = Math.max(box[1], r.pivot[1] - sy);
    box[2] = Math.max(box[2], r.w - r.pivot[0] + sx); box[3] = Math.max(box[3], r.h - r.pivot[1] + sy);
  }
  const [l, u, rt, dn] = box.map((v) => Math.ceil(v) + 12), w = l + rt, h = u + dn, foot = [l, u];
  const shot = (dir, i) => onScene(r, dir, i, { w, h, foot, at: viewOf(dir).at(...at), body: !flags["no-body"], grid: !flags["no-grid"] });
  const dir = join(flags.out ?? join(ROOT, ".look"), id.replace(/(^|\/)_/, "$1")), base = flags.name ?? "compare", made = [];
  const side = existsSync(join(FX_DIR, id + ".js")) ? await loadEffect(id) : null, s = side && renderFrames(side, { fps: r.fps });
  const best = flags.t ? Math.min(r.n - 1, Math.round(flags.t * r.fps)) : busiest(r), first = r.dirs[r.dirs.length > 1 ? 1 : 0];
  // the same moments of both views, one above the other
  const picks = [0.12, 0.3, 0.55, 0.8].map((k) => Math.round(k * (r.n - 1)));
  if (!picks.includes(best)) (picks.push(best), picks.sort((a, b) => a - b));
  const cells = [];
  if (s) for (const i of picks) cells.push({ w: s.w, h: s.h, data: s.frames[Math.min(i, s.n - 1)].color, text: `side ${(i / r.fps).toFixed(2)}s` });
  for (const i of picks) cells.push({ w, h, data: shot(first, i).data, text: `quarter ${first === "omni" ? "" : first + " "}${(i / r.fps).toFixed(2)}s` });
  made.push(save(join(dir, `${base}.png`), board(cells, picks.length, 1).png()));
  if (r.dirs.length > 1) {
    const all = r.dirs.map((d) => ({ w, h, data: shot(d, best).data, text: d }));
    made.push(save(join(dir, `${base}_dirs.png`), board(all, 4, 1).png()));
  }
  // both views playing side by side; every direction when there are 8
  const moving = r.dirs.length === 8 ? r.dirs : [first];
  const frames = Array.from({ length: r.n }, (_, i) => board([
    ...(s ? [{ w: s.w, h: s.h, data: s.frames[Math.min(i, s.n - 1)].color, text: "side" }] : []),
    ...moving.map((d) => ({ w, h, data: shot(d, i).data, text: d === "omni" ? "quarter" : d })),
  ], moving.length === 8 ? 3 : 2, moving.length === 8 ? 1 : zoom));
  const gif = join(dir, `${base}.gif`);
  if (writeVideo(gif, { w: frames[0].w, h: frames[0].h, fps: r.fps, frames: frames.map((f) => ({ color: f.data })) }, 1)) made.push(gif);
  console.log(`${id}  ${r.w}x${r.h}, pivot ${r.pivot}, ${r.dirs.length} x ${r.n} frames, ${r.layers.join(" ")}\n  ${made.join("\n  ")}`);
}
/** The frame with the most on it. */
function busiest(r) {
  const n = Array.from({ length: r.n }, (_, i) => r.layers.reduce((sum, l) => { for (let j = 3, f = r.frames[l][r.dirs[0]][i]; j < f.length; j += 4) sum += f[j] > 127; return sum; }, 0));
  return n.indexOf(Math.max(...n));
}

if (command === "look" && ids.length) {
  if (!hasWildgrave()) throw new Error("the trial scene is missing: set WILDGRAVE_DIR to the Wildgrave repository");
  let failed = 0;
  for (const id of isoIds(ids, flags.as)) await look(id).catch((e) => (failed++, console.error(`${id}  FAILED: ${e.stack}`)));
  process.exitCode = failed ? 1 : 0;
} else if (command === "verify") process.exitCode = await verify({ base: flags.base ?? "main", quick: flags.quick });
else {
  console.error("usage: node tools/iso.mjs look <id>... [--dirs 8] | verify");
  process.exitCode = 1;
}
