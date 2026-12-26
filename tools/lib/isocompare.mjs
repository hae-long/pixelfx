// `node tools/iso.mjs compare`: an effect as it was in another commit next to how it is now, by day and at night, each on the
// ground its view looks at. What is shown is what the game would show: the light from its halved sheet, the afterglow at its slower pace.

import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { join } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { project, through, viewOf } from "../../src/core/index.js";
import { ROOT, canvas, upscale, save } from "./fxlib.mjs";
import { COMMON, isoIds, isoSheets, loadIso, megabytes, renderIso } from "./isolib.mjs";
import { onScene, hasWildgrave, decodePNG, HEROES } from "./wildgrave.mjs";
import { unpacked } from "./base.mjs";

const PAD = 8, HEAD = 18, TITLE = 28, BACK = [17, 18, 26, 255], WHEN = ["day", "night"];

/** Pictures in a grid, each { w, h, data, text }. on: a grid already drawn with the same texts, to draw the next frame faster. */
function grid(list, cols, zoom = 1, on) {
  const w = Math.max(...list.map((c) => c.w)) * zoom, h = Math.max(...list.map((c) => c.h)) * zoom, lines = Math.ceil(list.length / cols);
  const img = on ? { ...on, data: on.data.slice() } : canvas(PAD + cols * (w + PAD), PAD + lines * (h + HEAD + PAD), BACK);
  list.forEach((c, i) => {
    const x = PAD + (i % cols) * (w + PAD), y = PAD + Math.floor(i / cols) * (h + HEAD + PAD), W = c.w * zoom * 4;
    if (!on) img.text(c.text.toUpperCase(), x, y + 2, 2);
    c.big ??= upscale(c.data, c.w, c.h, zoom);
    for (let j = 0; j < c.h * zoom; j++) img.data.set(c.big.subarray(j * W, (j + 1) * W), ((y + HEAD + j) * img.w + x) * 4);
  });
  return img;
}
/** A GIF. Its 255 colours show the glow in steps; the PNGs have it as it is. */
function writeGif(file, frames, fps) {
  const { w, h } = frames[0], vf = "split[a][b];[a]palettegen=max_colors=255:stats_mode=full[p];[b][p]paletteuse=dither=none";
  return new Promise((done, fail) => {
    const p = spawn("ffmpeg", ["-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${w}x${h}`, "-r", String(fps), "-i", "-", "-vf", vf, "-loop", "0", file], { stdio: ["pipe", "ignore", "inherit"] });
    p.on("error", fail);
    p.on("close", (code) => (code ? fail(new Error(`ffmpeg failed on ${file}`)) : done(file)));
    p.stdin.end(Buffer.concat(frames.map((f) => Buffer.from(f.data.buffer))));
  });
}

/** The effect as another commit draws it, by that commit's own tools, in a thread of its own: it has its own copy of the core. */
const then = (id, root) => new Promise((done, fail) => new Worker(fileURLToPath(import.meta.url), { workerData: { id, root } }).once("message", done).once("error", fail));
if (!isMainThread && workerData?.root) {
  const old = await import(pathToFileURL(join(workerData.root, "tools", "lib", "isolib.mjs")).href), r = old.renderIso(await old.loadIso(workerData.id), { layers: true });
  // a version from before the light was kept apart has one step a frame, and a sheet for every layer
  r.index ??= Array.from({ length: r.n }, (_, i) => i);
  r.mb = old.isoSheets ? old.megabytes(old.isoSheets(await old.loadIso(workerData.id), r)) : (r.w * r.h * 4 * r.n * r.dirs.length * r.layers.length) / 1048576;
  parentPort.postMessage(r);
}

const NAMES = { iso: "quarter", topdown: "top-down" };
/** Through the camera r was drawn with. Versions that don't say only had the quarter view. */
const seen = (r, fn) => through(r.view ?? "iso", fn);

async function one(id, { base, out, quick, options, view, palettes = [] }) {
  const fx = await loadIso(id), { iso, meta } = fx.mod, show = iso.show ?? {}, name = [id.split("/").pop(), ...palettes].join("-");
  const all = palettes.map((palette) => [palette, renderIso(fx, { view, options, palette })]), plain = renderIso(fx, { view, options, palette: all.length ? COMMON : undefined }), now = all.at(-1)?.[1] ?? plain;
  const sheets = isoSheets(fx, now), old = base && !all.length && (await then(id, unpacked(base)).catch(() => null));
  if (now.spill) console.error(`${id}  ${now.spill} px fell outside iso.size: grow it`);
  const turned = old && (old.view ?? "iso") !== now.view, list = all.length ? [["46 colours", plain], ...all] : [...(old ? [[turned ? NAMES[old.view ?? "iso"] : "before", old]] : []), [turned ? NAMES[now.view] : "now", now]], dirs = now.dirs, first = dirs.length === 8 ? "right" : dirs[0];
  const hero = palettes.find((n) => HEROES.includes(n)); // whose palette it is, stands there
  // one box for all of them, wherever the direction puts it: the drawing, the hero, and some of the light around them
  const box = [64, 98, 64, 30], at = (r, d) => seen(r, () => viewOf(d).at(...(show.at ?? [0, 0, 0]))), run = (r, d, t) => seen(r, () => viewOf(d).at(show.run?.(t) ?? 0));
  for (const [, r] of list) for (const d of dirs) {
    const [x, y] = seen(r, () => project(...at(r, d)));
    box[0] = Math.max(box[0], r.pivot[0] - x); box[1] = Math.max(box[1], r.pivot[1] - y);
    box[2] = Math.max(box[2], r.w - r.pivot[0] + x); box[3] = Math.max(box[3], r.h - r.pivot[1] + y);
  }
  const [l, u, rt, dn] = box.map((v) => Math.ceil(v) + 14), w = l + rt, h = u + dn, zoom = w > 300 ? 1 : w > 200 ? 2 : 3, lamp = show.lamp ?? [0, 0];
  const shot = (r, d, step, when) => {
    const t = step / 12, on = step < r.index.length;
    return onScene(on ? r : { ...r, frames: {}, light: undefined }, d, on ? r.index[step] : 0, { w, h, foot: [l, u], at: at(r, d), run: run(r, d, t), pose: { ...(hero ? { hero } : { hero: show.hero, ...show.pose?.(t) }) }, target: show.target, night: when === "night" ? lamp : undefined }).data;
  };
  const best = Math.round((show.t ?? 1 / 6) * 12), cell = (text, r, d, step, when) => ({ w, h, data: shot(r, d, step, when), text });
  const still = WHEN.flatMap((when) => list.map(([text, r]) => cell(`${text}  ${when}`, r, first, best, when)));
  const made = [save(join(out, `${name}.png`), grid(still, list.length, zoom).png())];
  for (const c of still) c.big = undefined;
  if (all.length && now.w <= 200 && zoom < 3) { // close up, or its colours are hard to see
    const [x, y] = seen(now, () => project(...at(now, first))), m = 16, cw = Math.min(w, now.w + m * 2), ch = Math.min(h, now.h + m * 2), x0 = Math.min(w - cw, Math.max(0, Math.round(l + x - now.pivot[0] - m))), y0 = Math.min(h - ch, Math.max(0, Math.round(u + y - now.pivot[1] - m)));
    const cut = (c) => { const data = new Uint8ClampedArray(cw * ch * 4); for (let j = 0; j < ch; j++) data.set(c.data.subarray(((y0 + j) * w + x0) * 4, ((y0 + j) * w + x0 + cw) * 4), j * cw * 4); return { w: cw, h: ch, data, text: c.text }; };
    made.push(save(join(out, `${name}_x3.png`), grid(still.map(cut), list.length, 3).png()));
  }
  save(join(out, "x1", `${name}.png`), grid(still, list.length, 1).png()); // for the summary
  // how it goes: moments of both at night, and of the new one by day
  const long = Math.max(...list.map(([, r]) => r.index.length)), picks = meta.loop ? [0, 2, 4, 6].filter((s) => s < long) : [0, 1, 2, 4, 6, 9, 13, 18, 23].filter((s) => s < long);
  const rows = [...list.map(([text, r]) => [text, r, "night"]), [list.at(-1)[0], now, "day"]];
  made.push(save(join(out, `${name}_time.png`), grid(rows.flatMap(([text, r, when]) => picks.map((s) => cell(`${text} ${when} ${(s / 12).toFixed(2)}s`, r, first, s, when))), picks.length).png()));
  if (dirs.length > 1) made.push(save(join(out, `${name}_dirs.png`), grid(dirs.map((d) => cell(d, now, d, best, "night")), 4).png()));
  if (show.variants && !all.length) { // the choices an effect leaves open
    const all = Object.entries(show.variants).map(([text, opts]) => [text, renderIso(fx, { view, options: { ...options, ...opts } })]);
    made.push(save(join(out, `${name}_options.png`), grid(WHEN.flatMap((when) => all.map(([text, r]) => cell(`${text}  ${when}`, r, first, best, when))), all.length, 3).png()));
    if (!quick) made.push(await writeGif(join(out, `${name}_options.gif`), Array.from({ length: now.index.length }, (_, s) => grid(WHEN.flatMap((when) => all.map(([text, r]) => cell(`${text}  ${when}`, r, first, s, when))), all.length, 3)), 12));
  }
  const mb = megabytes(sheets), body = sheets[0], light = sheets[1];
  const row = { id, palette: now.palette ?? COMMON, size: [now.w, now.h], frames: `${dirs.length} x ${now.n}`, seconds: now.index.length / 12, loop: now.loop, before: old?.mb, now: mb, body: megabytes([body]), light: light ? (light.png ? megabytes([light]) : "lamps") : null };
  writeFileSync(join(out, `${name}.json`), JSON.stringify(row));
  console.log(`${id}  ${row.frames} frames, ${row.seconds.toFixed(2)} s, ${now.w}x${now.h}, ${now.palette ?? COMMON}, sheet ${body.w}x${body.h}${light ? (light.png ? `, light ${light.w}x${light.h}` : ", light as a list") : ""}, ${old ? old.mb.toFixed(2) + " -> " : ""}${mb.toFixed(2)} MB`);
  if (!quick) {
    // playing: all start over together, after a rest
    const total = meta.loop ? list.reduce((n, [, r]) => { let m = n; while (m % r.index.length) m += n; return m; }, 1) : long + 5, kept = new Map(), first4 = dirs.length > 1 ? ["right", "down", "up_left"].filter((d) => dirs.includes(d)) : [];
    const play = first4.length ? first4 : [first], cells = WHEN.flatMap((when) => play.flatMap((d) => list.map(([text, r]) => ({ when, d, text, r }))));
    const at0 = (c, s) => {
      const j = meta.loop ? s % c.r.index.length : s, key = `${c.when} ${c.d} ${c.text} ${show.run || show.pose ? j : Math.min(j, c.r.index.length)}`;
      if (!kept.has(key)) kept.set(key, cell(`${c.text}  ${c.when}${play.length > 1 ? " " + c.d : ""}`, c.r, c.d, j, c.when));
      return kept.get(key);
    };
    const cols = play.length * list.length, z = Math.min(zoom, w * cols > 700 ? 1 : 2), blank = grid(cells.map((c) => at0(c, 0)), cols, z);
    for (const c of kept.values()) c.big = undefined;
    made.push(await writeGif(join(out, `${name}.gif`), Array.from({ length: total }, (_, s) => grid(cells.map((c) => at0(c, s)), cols, z, blank)), 12));
  }
  console.log("  " + made.join("\n  "));
}

/**
 * Every effect given, each in a process of its own, and all of them on one picture. quick: no GIFs. palettes: names from
 * src/iso/palettes.js, to see the effect in the common colours and in each of these instead of before and now.
 */
export async function compare(patterns, { base, view, palettes = [], out = join(ROOT, ".look", palettes.length ? "palettes" : "compare"), quick, options } = {}) {
  if (!hasWildgrave()) throw new Error("the scene is missing: set WILDGRAVE_DIR to the Wildgrave repository");
  mkdirSync(out, { recursive: true });
  const ids = isoIds(patterns);
  if (ids.length === 1) { await one(ids[0], { base, out, quick, options, view, palettes }); return 0; }
  if (palettes.length) throw new Error("one effect at a time with --palette");
  if (base) unpacked(base); // before they all want it
  const left = [...ids];
  let failed = 0;
  const work = async () => {
    for (let id; (id = left.shift()); )
      failed += await new Promise((done) => spawn(process.execPath, [join(ROOT, "tools", "iso.mjs"), "compare", id, "--out", out, ...(base ? ["--base", base] : ["--no-base"]), ...(view ? ["--view", view] : []), ...(quick ? ["--quick"] : [])], { stdio: "inherit" }).on("close", done)) ? 1 : 0;
  };
  await Promise.all(Array.from({ length: Math.max(2, Math.floor(availableParallelism() / 3)) }, work));
  if (failed) return 1;
  // side by side while they fit, then below, the tall ones first
  const all = ids.map((id) => ({ name: id.split("/").pop(), ...decodePNG(readFileSync(join(out, "x1", `${id.split("/").pop()}.png`))) })).sort((a, b) => b.h - a.h || b.w - a.w), most = Math.max(2400, ...all.map((r) => r.w));
  let y = 0;
  for (let rest = all; rest.length; ) {
    let x = 0;
    const tall = rest[0].h, row = [];
    for (const r of rest) if (x + r.w <= most) ((r.x = x), (r.y = y), (x += r.w), row.push(r));
    rest = rest.filter((r) => !row.includes(r));
    y += tall + TITLE;
  }
  const img = canvas(Math.max(...all.map((r) => r.x + r.w)), y, BACK);
  for (const r of all) (img.text(r.name.toUpperCase(), r.x + PAD, r.y + 10, 3, [247, 197, 59]), img.paste(r.data, r.w, r.h, r.x, r.y + TITLE));
  console.log("  " + save(join(out, "summary.png"), img.png()));
  const rows = ids.map((id) => JSON.parse(readFileSync(join(out, `${id.split("/").pop()}.json`), "utf8"))), sum = (k) => rows.reduce((n, r) => n + (r[k] ?? 0), 0);
  console.log(`  all ${rows.length}: ${base ? sum("before").toFixed(1) + " -> " : ""}${sum("now").toFixed(1)} MB in the graphics card`);
  return 0;
}
