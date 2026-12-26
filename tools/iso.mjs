#!/usr/bin/env node
// Look at the effects of src/iso on Wildgrave's ground, seen from above as in the game, and check that they are still right.
//
//   node tools/iso.mjs look holy/heal-aoe             .look/holy/heal-aoe/: side view next to the game's view, PNG and GIF
//   node tools/iso.mjs look melee/sword-slash           and every direction on one picture
//   node tools/iso.mjs compare holy/heal-aoe          .look/compare/: as it was in another commit and as it is now, by day and night
//   node tools/iso.mjs palettes                       .look/palettes/: the colours of every palette in src/iso/palettes.js, and a taste of each
//   node tools/iso.mjs verify                         the projection, every effect in src/iso, and the side view untouched
//   node tools/iso.mjs verify impacts                   only these effects
//
// --view iso: the quarter view the game had until 2026-12-26 (look, compare).
// look: --dirs 1|8|16 (the effect's own number otherwise) --as stand|aim|along --out DIR --zoom N --opts JSON --t S (the moment to show)
//       --at X,Y,H (where the effect sits, ahead of, to the right of and above the feet) --no-body --no-grid --name NAME --palette NAME
//       (common: the game's 46 colours; the effect's own palette otherwise)
// compare: --base COMMIT (4fbfe5f otherwise: the quarter view) --no-base (only as it is now) --out DIR --quick (no GIFs) --opts JSON
//          --palette A,B (the common 46 colours next to these palettes, into .look/palettes/; one effect at a time)
// verify: --base main (what the side view must still equal) --quick (skip the side view) --side (nothing but the side view)
//
// Sheets for the game come from tools/render.mjs --view topdown. The scene is read from the Wildgrave repository.

import { join } from "node:path";
import { existsSync } from "node:fs";
import { lookThrough, project, viewOf } from "../src/core/index.js";
import { ROOT, FX_DIR, loadEffect, renderFrames, canvas, upscale, save, writeVideo } from "./lib/fxlib.mjs";
import { VIEW, isoIds, loadIso, renderIso } from "./lib/isolib.mjs";
import { onScene, hasWildgrave } from "./lib/wildgrave.mjs";
import { verify } from "./lib/isoverify.mjs";
import { compare } from "./lib/isocompare.mjs";
import { swatches } from "./lib/swatches.mjs";
import { QUARTER } from "./lib/base.mjs";

const args = process.argv.slice(2), flags = {}, words = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (!a.startsWith("--")) words.push(a);
  else if (["no-body", "no-grid", "no-base", "quick", "side"].includes(a.slice(2))) flags[a.slice(2)] = true;
  else flags[a.slice(2)] = args[++i];
}
const [command, ...ids] = words, view = flags.view ?? VIEW;
lookThrough(view);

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
  const fx = await loadIso(id, flags.as), show = fx.mod.iso?.show ?? {}, at = flags.at?.split(",").map(Number) ?? show.at ?? [0, 0, 0];
  const r = renderIso(fx, { view, dirs: flags.dirs && +flags.dirs, palette: flags.palette, options: flags.opts ? JSON.parse(flags.opts) : undefined }), n = r.index.length; // in steps
  if (r.spill) console.error(`${id}  ${r.spill} px fell outside iso.size: grow it`);
  // room for the effect wherever its direction puts it, and for the knight
  const box = [64, 98, 64, 26];
  const run = (dir, t) => viewOf(dir).at(show.run?.(t) ?? 0);
  for (const d of r.dirs) {
    const [a, sy] = project(...viewOf(d).at(...at));
    box[0] = Math.max(box[0], r.pivot[0] - a); box[1] = Math.max(box[1], r.pivot[1] - sy);
    box[2] = Math.max(box[2], r.w - r.pivot[0] + a); box[3] = Math.max(box[3], r.h - r.pivot[1] + sy);
  }
  const [l, u, rt, dn] = box.map((v) => Math.ceil(v) + 12), w = l + rt, h = u + dn, foot = [l, u];
  const hero = (t) => ({ hero: show.hero, ...show.pose?.(t) });
  const shot = (dir, i, of = r) => onScene(of, dir, of.index[i], { w, h, foot, at: viewOf(dir).at(...at), run: run(dir, i / r.fps), body: !flags["no-body"], grid: !flags["no-grid"], pose: hero(i / r.fps), target: show.target });
  const zoom = +(flags.zoom ?? (w > 300 ? 1 : 2));
  const dir = join(flags.out ?? join(ROOT, ".look"), id.replace(/(^|\/)_/, "$1")), base = flags.name ?? "compare", made = [];
  const side = existsSync(join(FX_DIR, id + ".js")) ? await loadEffect(id) : null, s = side && renderFrames(side, { fps: r.fps });
  const best = flags.t || show.t !== undefined ? Math.min(n - 1, Math.round((flags.t ?? show.t) * r.fps)) : r.index.indexOf(busiest(r)), first = r.dirs[r.dirs.length === 8 ? 2 : 0];
  // each view's own moments, from its start to its end; every frame of a short effect
  const spread = (n, k) => (n <= k ? Array.from({ length: n }, (_, i) => i) : Array.from({ length: k }, (_, i) => Math.round(((i + 0.5) / k) * n - 0.5)));
  const picks = spread(n, 9), wide = w > 300 ? 3 : 5, rows = [];
  if (s) rows.push(board(spread(s.n, 6).map((i) => ({ w: s.w, h: s.h, data: s.frames[i].color, text: `side ${(i / r.fps).toFixed(2)}s` })), 6, 1));
  rows.push(board(picks.map((i) => ({ w, h, data: shot(first, i).data, text: `${view} ${first === "omni" ? "" : first + " "}${(i / r.fps).toFixed(2)}s` })), Math.min(picks.length, wide), 1));
  made.push(save(join(dir, `${base}.png`), stack(rows).png()));
  // the chosen moment three times as big; of a few directions when there are several
  const some = r.dirs.length === 8 ? r.dirs.filter((_, i) => i % 2) : r.dirs.length === 16 ? [0, 2, 5, 12].map((i) => r.dirs[i]) : r.dirs;
  made.push(save(join(dir, `${base}_x3.png`), board(some.map((d) => ({ w, h, data: shot(d, best).data, text: `${d === "omni" ? "" : d + " "}${(best / r.fps).toFixed(2)}s x3` })), Math.min(2, some.length), 3).png()));
  if (r.dirs.length > 1) {
    const all = r.dirs.map((d) => ({ w, h, data: shot(d, best).data, text: d }));
    made.push(save(join(dir, `${base}_dirs.png`), board(all, 4, 1).png()));
  }
  // the choices an effect leaves open, next to each other
  if (show.variants) {
    const all = Object.entries(show.variants).map(([text, options]) => ({ w, h, data: shot(first, best, renderIso(fx, { view, options, palette: flags.palette })).data, text }));
    made.push(save(join(dir, `${base}_options.png`), board(all, Math.min(4, all.length), 3).png()));
  }
  // both views playing side by side; every direction when there are several. The shorter one starts over while the longer plays on
  const moving = r.dirs.length > 1 ? r.dirs : [first], cols = moving.length > 1 ? 4 : 1, rest = r.loop ? 0 : 5, turn = n + rest;
  const total = s ? Math.max(turn, Math.ceil((s.n + (side.meta.loop ? 0 : rest)) / turn) * turn) : turn, blank = canvas(w, h);
  const played = [];
  const frames = Array.from({ length: total }, (_, i) => {
    const j = i % turn, ours = (played[j] ??= board(moving.map((d) => ({ w, h, data: j < n ? shot(d, j).data : still(d), text: d === "omni" ? view : d })), cols, zoom));
    return s ? stack([board([{ w: s.w, h: s.h, data: s.frames[side.meta.loop ? i % s.n : Math.min(i, s.n - 1)].color, text: "side" }], 1, zoom), ours], cols === 1) : ours;
  });
  function still(d) { return onScene({ ...r, frames: {}, light: undefined }, d, 0, { w, h, foot, body: !flags["no-body"], grid: !flags["no-grid"], run: run(d, n / r.fps), at: viewOf(d).at(...at), target: show.target, pose: hero(n / r.fps) }).data ?? blank.data; }
  const gif = join(dir, `${base}.gif`);
  if (writeVideo(gif, { w: frames[0].w, h: frames[0].h, fps: r.fps, frames: frames.map((f) => ({ color: f.data })) }, 1)) made.push(gif);
  console.log(`${id}  ${r.w}x${r.h}, pivot ${r.pivot}, radius ${r.radius.toFixed(2)}, lift ${r.lift}, ${r.loop ? "loop" : "once"}, ${r.dirs.length} x ${r.n} frames, ${r.layers.join(" ")}\n  ${made.join("\n  ")}`);
}
/** Pictures under each other, or beside each other. */
function stack(imgs, beside = false) {
  const sum = (k) => imgs.reduce((n, i) => n + i[k], 0), most = (k) => Math.max(...imgs.map((i) => i[k]));
  const img = beside ? canvas(sum("w"), most("h"), INK) : canvas(most("w"), sum("h"), INK);
  let at = 0;
  for (const i of imgs) {
    img.paste(i.data, i.w, i.h, beside ? at : 0, beside ? 0 : at);
    at += beside ? i.w : i.h;
  }
  return img;
}
/** The frame with the most on it. */
function busiest(r) {
  const n = Array.from({ length: r.n }, (_, i) => r.layers.reduce((sum, l) => { for (let j = 3, f = r.frames[l][r.dirs[0]][i]; j < f.length; j += 4) sum += f[j] > 127; return sum; }, 0));
  return n.indexOf(Math.max(...n));
}

if (command === "look" && ids.length) {
  if (!hasWildgrave()) throw new Error("the scene is missing: set WILDGRAVE_DIR to the Wildgrave repository");
  let failed = 0;
  for (const id of isoIds(ids, flags.as)) await look(id).catch((e) => (failed++, console.error(`${id}  FAILED: ${e.stack}`)));
  process.exitCode = failed ? 1 : 0;
} else if (command === "compare" && ids.length) process.exitCode = await compare(ids, { base: flags["no-base"] ? undefined : flags.base ?? QUARTER, view: flags.view, out: flags.out, quick: flags.quick, palettes: flags.palette?.split(","), options: flags.opts ? JSON.parse(flags.opts) : undefined });
else if (command === "palettes") process.exitCode = await swatches({ out: flags.out });
else if (command === "verify") process.exitCode = await verify({ base: flags.base ?? "main", quick: flags.quick, side: flags.side, ids: ids.length ? isoIds(ids) : undefined });
else {
  console.error("usage: node tools/iso.mjs look <id>... [--dirs 8] | compare <id>... [--palette NAME] | palettes | verify [<id>...]");
  process.exitCode = 1;
}
