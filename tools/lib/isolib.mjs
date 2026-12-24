// The quarter view's export: every direction and layer of an effect, in sheets Wildgrave can take over.
// The format is described in docs/QUARTER_VIEW.md.

import { existsSync } from "node:fs";
import { join } from "node:path";
import { createFrame, clearFrame, createFx, composite, resolveOptions, fromSide, viewOf, dirNames, cells, project, TILE, LAYERS } from "../../src/core/index.js";
import { ROOT, FX_DIR, allIds, loadEffect, resolveIds, edgeFade, canvas, save, writeVideo } from "./fxlib.mjs";

export const ISO_DIR = join(ROOT, "src", "iso");
const SHEET_W = 4096; // the widest sheet Wildgrave's converter makes
const FPS = 12; // the game's effects step at about 12 fps
const M = 16; // margin round the canvas while drawing, to catch what falls off it
const FAINT = 4; // alpha below this doesn't count as drawn

/** Ids for the quarter view: those in src/iso, plus any side-view effect when a plane is given to use it as it is. */
export function isoIds(patterns, plane) {
  if (plane) return resolveIds(patterns);
  return patterns.flatMap((p) => {
    if (existsSync(join(ISO_DIR, p + ".js"))) return [p];
    const all = allIds(ISO_DIR), re = new RegExp("^" + p.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + "(/.*)?$");
    const hits = all.filter((id) => re.test(id));
    if (hits.length) return hits;
    throw new Error(`${p} has no quarter-view version in src/iso. Write one (docs/QUARTER_VIEW.md), or try the side view as it is with --as stand|aim|along`);
  });
}

/** The quarter-view module of an effect. */
export async function loadIso(id, plane) {
  if (plane) {
    const fx = await loadEffect(id, FX_DIR);
    return { ...fx, mod: fromSide(fx.mod, plane) };
  }
  const fx = await loadEffect(id, ISO_DIR);
  if (!fx.mod.iso) throw new Error(`${id}: src/iso effects export iso`);
  return fx;
}

/** The canvas and the pivot on it; an effect may work them out from its options. */
export function stageOf({ meta, iso }, options) {
  const o = resolveOptions(meta, options), get = (v) => (typeof v === "function" ? v(o) : v);
  return { size: get(iso.size), origin: get(iso.origin) };
}

/**
 * Render every direction. Returns { w, h, pivot, fps, n, loop, dirs, layers, radius, spill, frames: { layer: { dir: [RGBA] } } }.
 * All frames share one size, one pivot and one count. opts: { dirs: 1|8|16 (the effect's own number otherwise), layers (keep them apart), fps, seed, options }.
 */
export function renderIso(fx, opts = {}) {
  const { meta, iso } = fx.mod, { size: [W, H], origin: [OX, OY] } = stageOf(fx.mod, opts.options), dirs = dirNames(opts.dirs ?? iso.dirs ?? 1), fps = opts.fps ?? FPS;
  const n = meta.loop ? Math.max(1, Math.round(meta.duration * fps)) : Math.ceil(meta.duration * fps - 1e-6) + 1;
  const dt = meta.loop ? meta.duration / n : 1 / fps, names = opts.layers ? LAYERS : ["all"];
  const cw = W + M * 2, ch = H + M * 2, frame = createFrame(cw, ch, -M, -M), raw = {}, drawn = {};
  let x0 = OX, y0 = OY, x1 = OX, y1 = OY, last = -1, spill = 0, options;
  for (const name of names) raw[name] = {};
  for (const dir of dirs) {
    const inst = createFx(fx.mod, { ...(opts.options ?? {}), ...(opts.seed === undefined ? {} : { seed: opts.seed }), view: "iso", dir, x: OX, y: OY });
    options = inst.options;
    for (const name of names) raw[name][dir] = [];
    for (let i = 0; i < n; i++) {
      if (i > 0) inst.update(!meta.loop && i === n - 1 ? dt + 1e-6 : dt); // a one-shot's last frame is past its end
      for (const name of names) {
        clearFrame(frame);
        inst.draw(frame, name === "all" ? undefined : name);
        for (let j = 0; j < frame.color.length; j++) {
          if (!(frame.color[j] >>> 24)) continue;
          const x = (j % cw) - M, y = Math.floor(j / cw) - M;
          if (x < 0 || y < 0 || x >= W || y >= H) spill++;
        }
        const inner = { w: W, h: H, color: cut(frame.color, cw, M, M, W, H), light: cut(frame.light, cw, M, M, W, H) };
        edgeFade(inner);
        const rgba = composite(inner, new Uint8ClampedArray(W * H * 4), null);
        let hit = false;
        for (let j = 3, k = 0; j < rgba.length; j += 4, k++) {
          if (rgba[j] < FAINT) continue;
          hit = true;
          const x = k % W, y = (k - x) / W;
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
        if (hit) { drawn[name] = true; last = Math.max(last, i); }
        raw[name][dir].push(hit ? rgba : null);
      }
    }
  }
  if (last < 0) throw new Error(`${fx.id} draws nothing`);
  // the same crop and the same length for everything; layers that never draw are left out
  const w = x1 - x0 + 1, h = y1 - y0 + 1, count = meta.loop ? n : last + 1, frames = {}, layers = names.filter((l) => drawn[l]);
  for (const l of layers) {
    frames[l] = {};
    for (const dir of dirs) frames[l][dir] = raw[l][dir].slice(0, count).map((f) => crop(f, W, x0, y0, w, h));
  }
  const radius = typeof iso.radius === "function" ? iso.radius(options) : iso.radius ?? Math.max(OX - x0, x1 - OX) / cells(1);
  const lift = Math.round(-project(0, 0, typeof iso.lift === "function" ? iso.lift(options) : iso.lift ?? 0)[1]);
  return { w, h, pivot: [OX - x0, OY - y0], fps: 1 / dt, n: count, loop: !!meta.loop, dirs, layers, radius, lift, spill, frames };
}
function cut(src, stride, x, y, w, h) {
  const out = new Uint32Array(w * h);
  for (let j = 0; j < h; j++) out.set(src.subarray((y + j) * stride + x, (y + j) * stride + x + w), j * w);
  return out;
}
function crop(rgba, W, x, y, w, h) {
  const out = new Uint8ClampedArray(w * h * 4);
  if (rgba) for (let j = 0; j < h; j++) out.set(rgba.subarray(((y + j) * W + x) * 4, ((y + j) * W + x + w) * 4), j * w * 4);
  return out;
}

const round = (v, k = 100) => Math.round(v * k) / k;
/** Wildgrave's name for an effect: letters, digits and underscores. */
export const fileName = (id) => id.split("/").pop().replace(/^_+/, "").replace(/[^a-z0-9]+/gi, "_").toLowerCase();

/** One layer as a sheet: a direction to a row, frames left to right. Returns { name, png, json }. */
export function isoSheet(fx, r, layer) {
  const base = fileName(fx.id), name = layer === "all" ? base : `${base}_${layer}`, { w, h, n, dirs } = r;
  const cols = Math.min(n, Math.max(1, Math.floor(SHEET_W / w))), lines = Math.ceil(n / cols), ms = Math.round(1000 / r.fps);
  const img = canvas(cols * w, lines * dirs.length * h, [0, 0, 0, 0]), frames = [];
  dirs.forEach((dir, d) => r.frames[layer][dir].forEach((f, i) => {
    const x = (i % cols) * w, y = (d * lines + Math.floor(i / cols)) * h;
    img.paste(f, w, h, x, y);
    frames.push({ filename: `${name} ${dir} ${i}`, frame: { x, y, w, h }, rotated: false, trimmed: false, spriteSourceSize: { x: 0, y: 0, w, h }, sourceSize: { w, h }, duration: ms });
  }));
  const json = {
    frames,
    meta: {
      app: "https://github.com/hae-long/pixelfx", version: "1", image: `${name}.png`, format: "RGBA8888", size: { w: img.w, h: img.h }, scale: "1",
      frameTags: dirs.map((dir, d) => ({ name: dir, from: d * n, to: (d + 1) * n - 1, direction: "forward" })),
      pixelfx: { id: fx.id, name: fx.meta.name, fps: round(r.fps), loop: r.loop, frames: n, frameSize: [w, h], pivot: r.pivot, columns: cols },
      // the fields of Wildgrave's own sheets, under their names
      wildgrave: {
        name, frame_w: w, frame_h: h, frames: n, columns: cols, lines_per_row: lines, rows: dirs,
        row_angles_deg: dirs.map((d) => (d === "omni" ? null : round((viewOf(d).screen * 180) / Math.PI))),
        durations_ms: Array(n).fill(ms), fps: round(r.fps), pivot: { x: r.pivot[0], y: r.pivot[1] }, loop: r.loop,
        radius_cells: round(r.radius), lift_px: r.lift, perspective_y: TILE[1] / TILE[0], layer, layers: r.layers,
      },
    },
  };
  return { name, png: img.png(), json };
}

/** `node tools/render.mjs ... --view iso` */
export async function renderIsoCommand(patterns, flags) {
  let failed = 0, ids;
  try {
    ids = isoIds(patterns, flags.as);
  } catch (e) {
    console.error(e.message);
    return 1;
  }
  for (const id of ids) {
    try {
      const fx = await loadIso(id, flags.as);
      const r = renderIso(fx, {
        dirs: flags.dirs && +flags.dirs, layers: flags.layers, fps: flags.fps ? +flags.fps : undefined,
        seed: flags.seed ? +flags.seed : undefined, options: flags.opts ? JSON.parse(flags.opts) : undefined,
      });
      if (r.spill) console.error(`${id}  ${r.spill} px fell outside iso.size: grow it`);
      const dir = join(flags.out ?? join(ROOT, "records"), id.replace(/(^|\/)_/, "$1"), "iso"), made = [];
      for (const layer of r.layers) {
        const s = isoSheet(fx, r, layer);
        made.push(save(join(dir, `${s.name}.png`), s.png));
        if (flags.sheet) save(join(dir, `${s.name}.json`), JSON.stringify(s.json, null, 1));
        if (flags.gif) writeVideo(join(dir, `${s.name}.gif`), rowsOf(r, layer), +(flags.scale ?? 2), {});
      }
      console.log(`${id}  ${r.dirs.length} direction(s) x ${r.n} frames, ${r.w}x${r.h}, pivot ${r.pivot}  ->  ${made.join("  ")}`);
    } catch (e) {
      failed++;
      console.error(`${id}  FAILED: ${e.stack ?? e}`);
    }
  }
  return failed ? 1 : 0;
}
/** Every direction side by side on a dark ground, as frames for a GIF. */
function rowsOf(r, layer) {
  const cols = Math.min(4, r.dirs.length), lines = Math.ceil(r.dirs.length / cols);
  const frames = Array.from({ length: r.n }, (_, i) => {
    const img = canvas(cols * r.w, lines * r.h, [30, 33, 42, 255]);
    r.dirs.forEach((d, j) => img.paste(r.frames[layer][d][i], r.w, r.h, (j % cols) * r.w, Math.floor(j / cols) * r.h));
    return { color: img.data };
  });
  return { w: cols * r.w, h: lines * r.h, fps: r.fps, frames };
}
