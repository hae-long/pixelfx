// The export for Wildgrave's screen: every direction and layer of an effect, in sheets the game can take over, seen from above
// (topdown, the game's view) or in the quarter view it had before (iso). The format is described in docs/WILDGRAVE_VIEW.md.

import { existsSync } from "node:fs";
import { join } from "node:path";
import { createFrame, clearFrame, createFx, resolveOptions, fromSide, viewOf, dirNames, camera, through, cells, project, LAYERS } from "../../src/core/index.js";
import { colorsOf, paletteOf, paletteOptions } from "../../src/iso/palettes.js";
import { ROOT, FX_DIR, allIds, loadEffect, resolveIds, edgeFade, save, writeVideo } from "./fxlib.mjs";
import { boxOf, pack } from "./atlas.mjs";
import { encodePNG } from "./png.mjs";

export const ISO_DIR = join(ROOT, "src", "iso");
const FPS = 12; // the game's effects step at about 12 fps
const HOLD = 2; // steps each frame of the afterglow stays
const GLOW = 2; // one pixel of the light's sheet covers this many of the screen, each way
const LAMPS = 24; // up to this many round glows a frame, and no other light, the game draws them itself instead of a sheet
const FAINT = 6; // alpha, or light, below this counts as nothing
const SPREAD = 150; // margin round the canvas while drawing: light reaches further than the drawing, and what falls off shows
/** How much of an effect's light shows by day; at night all of it does. */
export const DAYLIGHT = 0.65;

/** The view the game has; "iso" is the quarter view it had until 2026-12-26. */
export const VIEW = "topdown";
/** The name that asks for an effect's own colours, from the game's common 46, instead of its palette. */
export const COMMON = "common";

/** Ids for the ground: those in src/iso, plus any side-view effect when a plane is given to use it as it is. */
export function isoIds(patterns, plane) {
  if (plane) return resolveIds(patterns);
  return patterns.flatMap((p) => {
    if (existsSync(join(ISO_DIR, p + ".js"))) return [p];
    const all = allIds(ISO_DIR), re = new RegExp("^" + p.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + "(/.*)?$");
    const hits = all.filter((id) => re.test(id));
    if (hits.length) return hits;
    throw new Error(`${p} has no version for the ground in src/iso. Write one (docs/WILDGRAVE_VIEW.md), or try the side view as it is with --as stand|aim|along`);
  });
}

/** The module of an effect on the ground. */
export async function loadIso(id, plane) {
  if (plane) {
    const fx = await loadEffect(id, FX_DIR);
    return { ...fx, mod: fromSide(fx.mod, plane) };
  }
  const fx = await loadEffect(id, ISO_DIR);
  if (!fx.mod.iso) throw new Error(`${id}: src/iso effects export iso`);
  return fx;
}

/** The canvas and the pivot on it, for the camera in use; an effect may work them out from its options. */
export function stageOf({ meta, iso }, options) {
  const o = resolveOptions(meta, options), get = (v) => (typeof v === "function" ? v(o) : v);
  return { size: get(iso.size), origin: get(iso.origin) };
}

/**
 * Render every direction and layer. Returns { w, h, pivot, n, loop, times, index, tail, dirs, layers, radius, lift, spill,
 * frames: { layer: { dir: [RGBA] } }, light }. All frames share one box, one pivot and one count. times: how many steps of 1/12 s each
 * frame stays; index: the frame of every step; tail: the first frame of the afterglow (iso.tail), whose frames stay HOLD steps.
 * light is what the game adds on top of everything: { w, h, pivot, scale, frames: { dir: [RGBA] } }, colours over black, one pixel to
 * scale screen pixels; or { lamps: { dir: [[{ x, y, rx, ry, c, k }]] } } when it is all round glows; or nothing.
 * opts: { view: "topdown" (otherwise) | "iso", dirs: 1|8|16 (the effect's own number otherwise), fps, seed, palette (a name in src/iso/palettes.js,
 * or "common": the colours it is written in; the effect's own palette otherwise), options, hold, glow (1: the light in full), lamps: false (always a sheet) }.
 */
export const renderIso = (fx, opts = {}) => through(opts.view ?? VIEW, () => render(fx, opts));
function render(fx, opts) {
  const { iso, meta } = fx.mod, { size: [W, H], origin: [OX, OY] } = stageOf(fx.mod, opts.options), dirs = dirNames(opts.dirs ?? iso.dirs ?? 1), fps = opts.fps ?? FPS;
  const steps = meta.loop ? Math.max(1, Math.round(meta.duration * fps)) : Math.ceil(meta.duration * fps - 1e-6) + 1, dt = meta.loop ? meta.duration / steps : 1 / fps;
  const palette = opts.palette === COMMON ? undefined : opts.palette ?? iso.palette, given = palette ? { ...paletteOptions(palette, fx.mod), ...opts.options } : opts.options;
  // which steps are kept, and for how long
  const from = iso.tail && !meta.loop ? Math.round(iso.tail * fps) : Infinity, hold = opts.hold ?? HOLD, kept = [];
  for (let i = 0; i < steps; i += i < from ? 1 : hold) kept.push(i);
  const M = SPREAD, cw = W + M * 2, ch = H + M * 2, frame = createFrame(cw, ch, -M, -M), raw = {}, lights = {}, lamps = {};
  let x0 = OX, y0 = OY, x1 = OX, y1 = OY, last = -1, spill = 0, round = true, options;
  for (const l of LAYERS) raw[l] = {};
  for (const dir of dirs) {
    const inst = createFx(fx.mod, { ...given, ...(opts.seed === undefined ? {} : { seed: opts.seed }), view: camera().name, dir, x: OX, y: OY });
    options = inst.options;
    for (const l of LAYERS) raw[l][dir] = [];
    lights[dir] = []; lamps[dir] = [];
    for (let i = 0, k = 0; i < steps; i++) {
      if (i > 0) inst.update(!meta.loop && i === steps - 1 ? dt + 1e-6 : dt); // a one-shot's last step is past its end
      if (i !== kept[k]) continue;
      const list = [];
      clearFrame(frame);
      for (const l of LAYERS) {
        // the light gathers from layer to layer
        frame.color.fill(0);
        inst.draw(frame, l, list);
        const out = new Uint32Array(W * H);
        let hit = false;
        for (let y = 0, j = 0; y < ch; y++)
          for (let x = 0; x < cw; x++, j++) {
            const c = frame.color[j], sx = x - M, sy = y - M;
            if (c >>> 24 < FAINT) continue;
            if (sx < 0 || sy < 0 || sx >= W || sy >= H) { spill++; continue; }
            out[sy * W + sx] = c;
            hit = true;
            if (sx < x0) x0 = sx; if (sx > x1) x1 = sx; if (sy < y0) y0 = sy; if (sy > y1) y1 = sy;
          }
        if (hit) last = Math.max(last, k);
        raw[l][dir].push(hit ? new Uint8ClampedArray(out.buffer) : null);
      }
      inst.draw(frame, "light", list);
      edgeFade(frame, 24);
      if (list.more || list.length > LAMPS) round = false;
      lights[dir].push(frame.light.slice());
      lamps[dir].push(list.map((q) => ({ ...q })));
      if (frame.light.some((c) => bright(c) >= FAINT)) last = Math.max(last, k);
      k++;
    }
  }
  if (last < 0) throw new Error(`${fx.id} draws nothing`);
  // the same box and the same length for everything; layers that never draw are left out
  const w = x1 - x0 + 1, h = y1 - y0 + 1, n = meta.loop ? kept.length : last + 1, frames = {}, layers = LAYERS.filter((l) => dirs.some((d) => raw[l][d].some(Boolean)));
  for (const l of layers) {
    frames[l] = {};
    for (const dir of dirs) frames[l][dir] = raw[l][dir].slice(0, n).map((f) => crop(f, W, x0, y0, w, h));
  }
  const times = kept.slice(0, n).map((s) => (s < from ? 1 : hold)), index = times.flatMap((t, i) => Array(t).fill(i)), tail = times.findIndex((_, i) => kept[i] >= from);
  const radius = typeof iso.radius === "function" ? iso.radius(options) : iso.radius ?? Math.max(OX - x0, x1 - OX) / cells(1);
  const lift = Math.round(-project(0, 0, typeof iso.lift === "function" ? iso.lift(options) : iso.lift ?? 0)[1]);
  const any = dirs.some((d) => lights[d].slice(0, n).some((f) => f.some((c) => bright(c) >= FAINT)));
  const light = !any ? undefined : round && opts.lamps !== false ? { lamps: Object.fromEntries(dirs.map((d) => [d, lamps[d].slice(0, n)])) } : lightOf(lights, cw, ch, [OX + M, OY + M], n, opts.glow ?? GLOW);
  return { w, h, pivot: [OX - x0, OY - y0], fps: 1 / dt, n, loop: !!meta.loop, times, index, tail: tail < 0 ? undefined : tail, dirs, layers, radius, lift, spill, frames, light, view: camera().name, palette, named: opts.palette && opts.palette !== iso.palette ? opts.palette : undefined };
}
const bright = (c) => Math.max(c & 255, (c >>> 8) & 255, (c >>> 16) & 255);
/** The light of every frame, cut to what is lit, k x k screen pixels to one. The colours lie over black: they are simply added. */
function lightOf(all, w, h, [ox, oy], n, k) {
  let x0 = ox, y0 = oy, x1 = ox, y1 = oy;
  for (const list of Object.values(all)) for (const f of list.slice(0, n)) for (let i = 0; i < f.length; i++) {
    if (bright(f[i]) < FAINT) continue;
    const x = i % w, y = (i - x) / w;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  // a pixel of the sheet begins at the pivot, and one empty row all round lets the light run out
  const l = Math.ceil((ox - x0) / k) + 1, u = Math.ceil((oy - y0) / k) + 1, cw = l + Math.ceil((x1 + 1 - ox) / k) + 1, ch = u + Math.ceil((y1 + 1 - oy) / k) + 1, frames = {};
  for (const [dir, list] of Object.entries(all))
    frames[dir] = list.slice(0, n).map((f) => {
      const out = new Uint8ClampedArray(cw * ch * 4);
      for (let y = 0; y < ch; y++)
        for (let x = 0; x < cw; x++) {
          const j = (y * cw + x) * 4, sum = [0, 0, 0];
          for (let v = 0; v < k; v++)
            for (let q = 0; q < k; q++) {
              const sx = ox + (x - l) * k + q, sy = oy + (y - u) * k + v;
              if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
              const c = f[sy * w + sx];
              sum[0] += c & 255; sum[1] += (c >>> 8) & 255; sum[2] += (c >>> 16) & 255;
            }
          for (let c = 0; c < 3; c++) out[j + c] = sum[c] / (k * k);
          out[j + 3] = 255;
        }
      return out;
    });
  return { w: cw, h: ch, pivot: [l * k, u * k], scale: k, frames };
}
function crop(rgba, W, x, y, w, h) {
  const out = new Uint8ClampedArray(w * h * 4);
  if (rgba) for (let j = 0; j < h; j++) out.set(rgba.subarray(((y + j) * W + x) * 4, ((y + j) * W + x + w) * 4), j * w * 4);
  return out;
}

const round = (v, k = 100) => Math.round(v * k) / k;
/** Wildgrave's name for an effect: letters, digits and underscores. */
export const fileName = (id) => id.split("/").pop().replace(/^_+/, "").replace(/[^a-z0-9]+/gi, "_").toLowerCase();

const drawn = (d, i) => d[i + 3] > 0, lit = (d, i) => d[i] + d[i + 1] + d[i + 2] > 2;
/**
 * What the game takes over: [{ name, png (or nothing), json, w, h, data }]. First all the layers in one sheet, then the light, in a sheet of its own or
 * as a list. Asked for in another palette than its own, an effect's sheets bear that one's name (hit_spark_knight). In `frames` come layer after layer, in a layer row after row, in a row frame after frame, each cut to what is on it.
 */
export const isoSheets = (fx, r) => through(r.view, () => sheets(fx, r));
function sheets(fx, r) {
  const base = fileName(fx.id) + (r.named ? `_${r.named}` : ""), { n, dirs } = r, ms = r.times.map((t) => Math.round((1000 * t) / r.fps));
  const common = {
    frames: n, rows: dirs, row_angles_deg: dirs.map((d) => (d === "omni" ? null : round((viewOf(d).screen * 180) / Math.PI))),
    durations_ms: ms, fps: round(r.fps), loop: r.loop, afterglow_from: r.tail ?? null, radius_cells: round(r.radius), lift_px: r.lift, view: r.view, perspective_y: camera().depth,
    ...(r.palette ? { palette: r.palette, palette_colors: colorsOf(r.palette) } : {}),
  };
  // rim: the light is stretched smoothly, so each piece keeps a black edge to run out into
  const sheet = (name, layers, of, blend, rim, test) => {
    const list = layers.flatMap((l) => dirs.flatMap((d) => of.frames[l][d].map((data, i) => ({ text: `${name} ${l} ${d} ${i}`, i, data, w: of.w, h: of.h, box: boxOf(data, of.w, of.h, test, rim) }))));
    const img = pack(list), k = of.scale ?? 1;
    const frames = list.map((f, i) => {
      const [x, y, w, h] = img.rects[i];
      return { filename: f.text, frame: { x, y, w, h }, rotated: false, trimmed: true, spriteSourceSize: { x: f.box?.[0] ?? 0, y: f.box?.[1] ?? 0, w, h }, sourceSize: { w: of.w, h: of.h }, duration: ms[f.i] };
    });
    if (blend === "add") for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
    const json = {
      frames,
      meta: {
        app: "https://github.com/hae-long/pixelfx", version: "2", image: `${name}.png`, format: "RGBA8888", size: { w: img.w, h: img.h }, scale: String(1 / k),
        frameTags: layers.flatMap((l, a) => dirs.map((d, b) => ({ name: `${l} ${d}`, from: (a * dirs.length + b) * n, to: (a * dirs.length + b + 1) * n - 1, direction: "forward" }))),
        pixelfx: { id: fx.id, name: fx.meta.name, loop: r.loop, pivot: of.pivot },
        // the fields of Wildgrave's own sheets, under their names
        wildgrave: { name, ...common, layers, frame_w: of.w, frame_h: of.h, pivot: { x: of.pivot[0], y: of.pivot[1] }, blend, screen_px: k },
      },
    };
    return { name, png: encodePNG(img.w, img.h, img.data), json, w: img.w, h: img.h, data: img.data };
  };
  const out = [sheet(base, r.layers, { ...r, scale: 1 }, "mix", 0, drawn)], name = `${base}_light`;
  if (r.light?.frames) out.push(sheet(name, ["light"], { ...r.light, frames: { light: r.light.frames } }, "add", 1, lit));
  else if (r.light) {
    const of = (q) => [round(q.x, 10), round(q.y, 10), round(q.rx, 10), round(q.ry, 10), "#" + [q.c, q.c >>> 8, q.c >>> 16].map((v) => (v & 255).toString(16).padStart(2, "0")).join(""), round(q.k)];
    out.push({ name, w: 0, h: 0, json: { meta: { app: "https://github.com/hae-long/pixelfx", version: "2", wildgrave: { name, ...common, layers: ["light"], blend: "add", lamp: "soft_glow" } }, lamps: Object.fromEntries(dirs.map((d) => [d, r.light.lamps[d].map((l) => l.map(of))])) } });
  }
  if (out[1]) (out[0].json.meta.wildgrave.light = name), (out[1].json.meta.wildgrave.day = DAYLIGHT);
  return out;
}
/** The one soft disc the listed glows are drawn with: white, its alpha falling off as the painter's glow does. */
export function softGlow(size = 128) {
  const data = new Uint8ClampedArray(size * size * 4).fill(255), c = size / 2;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) data[(y * size + x) * 4 + 3] = Math.round(255 * Math.max(0, 1 - Math.hypot(x + 0.5 - c, y + 0.5 - c) / c) ** 2);
  return encodePNG(size, size, data);
}
/** What the sheets take in the graphics card, in MB: four bytes a pixel. */
export const megabytes = (sheets) => sheets.reduce((n, s) => n + s.w * s.h * 4, 0) / 1048576;

/** `node tools/render.mjs ... --view topdown`, or iso */
export async function renderIsoCommand(patterns, flags) {
  let failed = 0, ids;
  try {
    through(flags.view, () => {});
    if (flags.palette && flags.palette !== COMMON) paletteOf(flags.palette);
    ids = isoIds(patterns, flags.as);
  } catch (e) {
    console.error(e.message);
    return 1;
  }
  const out = flags.out ?? join(ROOT, "records");
  for (const id of ids) {
    try {
      const fx = await loadIso(id, flags.as);
      const r = renderIso(fx, { view: flags.view, dirs: flags.dirs && +flags.dirs, fps: flags.fps ? +flags.fps : undefined, seed: flags.seed ? +flags.seed : undefined, palette: flags.palette, options: flags.opts ? JSON.parse(flags.opts) : undefined });
      if (r.spill) console.error(`${id}  ${r.spill} px fell outside iso.size: grow it`);
      const dir = join(out, id.replace(/(^|\/)_/, "$1"), flags.view), made = [], all = isoSheets(fx, r);
      for (const s of all) {
        if (s.png) made.push(save(join(dir, `${s.name}.png`), s.png));
        made.push(save(join(dir, `${s.name}.json`), JSON.stringify(s.json)));
        if (s.json.lamps) save(join(out, "soft_glow.png"), softGlow());
      }
      if (flags.gif) made.push(await preview(join(dir, `${all[0].name}.gif`), r, +(flags.scale ?? 2)));
      console.log(`${id}  ${r.dirs.length} direction(s) x ${r.n} frames, ${r.w}x${r.h}, pivot ${r.pivot}, ${megabytes(all).toFixed(2)} MB  ->  ${made.join("  ")}`);
    } catch (e) {
      failed++;
      console.error(`${id}  FAILED: ${e.stack ?? e}`);
    }
  }
  return failed ? 1 : 0;
}
/** Every direction side by side on a dark ground, layers and light together, as a GIF. */
async function preview(file, r, scale) {
  const { lay } = await import("./light.mjs"), { canvas } = await import("./fxlib.mjs"), pad = 40, w = r.w + pad * 2, h = r.h + pad * 2, cols = Math.min(4, r.dirs.length), lines = Math.ceil(r.dirs.length / cols);
  const frames = r.index.map((i) => {
    const img = canvas(cols * w, lines * h, [30, 33, 42, 255]);
    r.dirs.forEach((d, j) => {
      const x = (j % cols) * w + pad, y = Math.floor(j / cols) * h + pad;
      for (const l of r.layers) img.paste(r.frames[l][d][i], r.w, r.h, x, y);
      lay(img, r.light, d, i, x + r.pivot[0], y + r.pivot[1]);
    });
    return { color: img.data };
  });
  writeVideo(file, { w: cols * w, h: lines * h, fps: r.fps, frames }, scale);
  return file;
}
