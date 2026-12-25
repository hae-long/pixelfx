// `node tools/iso.mjs specs`: one effect under several specs next to each other, by day and at night, on Wildgrave's trial scene.

import { spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { project } from "../../src/core/index.js";
import { ROOT, canvas, upscale, save } from "./fxlib.mjs";
import { isoIds, loadIso, renderIso } from "./isolib.mjs";
import { onScene, hasWildgrave, decodePNG } from "./wildgrave.mjs";

const PAD = 8, HEAD = 18, TITLE = 28, BACK = [17, 18, 26, 255];
const VERSIONS = [
  ["A now", undefined],
  ["B + light", { light: true }],
  ["C light + alpha + length", { light: true, alpha: true, long: true }],
  ["D = C with 2 px lines", { light: true, alpha: true, long: true, line: 2 }],
];
const LIGHTS = ["day", "night"];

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

/** renderIso in a thread of its own: the long versions take their time. */
const rendered = (id, spec) => new Promise((done, fail) => new Worker(fileURLToPath(import.meta.url), { workerData: { id, spec } }).once("message", done).once("error", fail));
if (!isMainThread) parentPort.postMessage(renderIso(await loadIso(workerData.id), { layers: true, spec: workerData.spec }));

async function one(id, out, quick) {
  const fx = await loadIso(id), { iso, meta } = fx.mod, show = iso.show ?? {}, at = show.at ?? [0, 0, 0], name = id.split("/").pop();
  const list = await Promise.all(VERSIONS.filter(([, s]) => !(s?.line > 1) || iso.line).map(async ([text, spec]) => ({ text, r: await rendered(id, spec) })));
  for (const { text, r } of list) if (r.spill) console.error(`${id}  ${text}: ${r.spill} px fell outside iso.size: grow it`);
  // one box for all: every drawing, the knight, and some of the light around them
  const [ax, ay] = project(...at), box = [64, 98, 64, 30];
  for (const { r } of list) {
    box[0] = Math.max(box[0], r.pivot[0] - ax); box[1] = Math.max(box[1], r.pivot[1] - ay);
    box[2] = Math.max(box[2], r.w - r.pivot[0] + ax); box[3] = Math.max(box[3], r.h - r.pivot[1] + ay);
  }
  const [l, u, rt, dn] = box.map((v) => Math.ceil(v) + 14), w = l + rt, h = u + dn, zoom = w > 260 ? 1 : 2, lamp = show.lamp ?? [0, 0];
  const shot = (r, i, when) => onScene(i < r.n ? r : { ...r, frames: {}, light: undefined }, r.dirs[0], i, { w, h, foot: [l, u], at, night: when === "night" ? lamp : undefined });
  const frame = (r, t) => (r.loop ? Math.round(t * 12) % r.n : Math.round(t * 12)), best = show.t ?? 1 / 6;
  const cell = (v, t, when, text = `${v.text}  ${when}`) => ({ w, h, data: shot(v.r, frame(v.r, t), when).data, text });
  const still = LIGHTS.flatMap((when) => list.map((v) => cell(v, best, when)));
  const made = [save(join(out, `${name}.png`), grid(still, list.length, zoom).png())];
  // moments: how long each one lasts
  const long = Math.max(...list.map((v) => v.r.n)) / 12, times = [0, 0.17, 0.42, 0.75, 1.25, 2, 3, 4.25].filter((t) => t < long);
  const strip = list.filter((v) => !v.text.startsWith("D")).flatMap((v) => times.map((t) => cell(v, t, "night", `${v.text[0]} ${t.toFixed(2)}s`)));
  made.push(save(join(out, `${name}_time.png`), grid(strip, times.length).png()));
  const px = (f) => (f.w * f.h * 4) / 1048576;
  for (const { text, r } of list)
    console.log(`${id}  ${text}: ${r.n} frames ${(r.n / r.fps).toFixed(2)} s, ${r.w}x${r.h} x ${r.layers.length} layers${r.light ? `, light ${r.light.w}x${r.light.h}` : ""}, ${(r.n * (px(r) * r.layers.length + (r.light ? px(r.light) : 0))).toFixed(1)} MB in memory`);
  if (quick) return;
  // playing: a short one starts over every two seconds while the long one goes on
  const total = meta.loop ? list.reduce((n, v) => { let m = n; while (m % v.r.n) m += n; return m; }, 1) : Math.ceil((long + 0.4) / 2) * 24;
  const kept = new Map(), base = grid(still, list.length, zoom), frames = Array.from({ length: total }, (_, i) =>
    grid(LIGHTS.flatMap((when) => list.map((v) => {
      const j = meta.loop ? i % v.r.n : v.r.n <= 20 ? i % 24 : i, key = `${when} ${v.text} ${Math.min(j, v.r.n)}`;
      if (!kept.has(key)) kept.set(key, { w, h, data: shot(v.r, j, when).data, text: `${v.text}  ${when}` });
      return kept.get(key);
    })), list.length, zoom, base));
  made.push(await writeGif(join(out, `${name}.gif`), frames, 12));
  console.log("  " + made.join("\n  "));
}

/** Every effect given, each in a process of its own, and all of them on one picture. quick: no GIFs. */
export async function specs(patterns, out = join(ROOT, ".look", "spec-test"), quick) {
  if (!hasWildgrave()) throw new Error("the trial scene is missing: set WILDGRAVE_DIR to the Wildgrave repository");
  mkdirSync(out, { recursive: true });
  const ids = isoIds(patterns);
  if (ids.length === 1) await one(ids[0], out, quick);
  else {
    const codes = await Promise.all(ids.map((id) => new Promise((done) => spawn(process.execPath, [join(ROOT, "tools", "iso.mjs"), "specs", id, "--out", out, ...(quick ? ["--quick"] : [])], { stdio: "inherit" }).on("close", done))));
    if (codes.some(Boolean)) return 1;
    // side by side while they fit under the widest, then below
    const all = ids.map((id) => ({ name: id.split("/").pop(), ...decodePNG(readFileSync(join(out, `${id.split("/").pop()}.png`))) })), most = Math.max(...all.map((r) => r.w));
    let x = 0, y = 0, tall = 0;
    for (const r of all) {
      if (x && x + r.w > most) (x = 0), (y += tall + TITLE), (tall = 0);
      r.x = x; r.y = y;
      x += r.w; tall = Math.max(tall, r.h);
    }
    const img = canvas(most, y + tall + TITLE, BACK);
    for (const r of all) (img.text(r.name.toUpperCase(), r.x + PAD, r.y + 10, 3, [247, 197, 59]), img.paste(r.data, r.w, r.h, r.x, r.y + TITLE));
    console.log("  " + save(join(out, "summary.png"), img.png()));
  }
  return 0;
}
