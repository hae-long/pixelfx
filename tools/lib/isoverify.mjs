// The checks behind `node tools/iso.mjs verify`.

import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { spawn } from "node:child_process";
import { availableParallelism } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import {
  createFrame, clearFrame, isoPainterFor, viewOf, project, cells, dirNames, GroundParticles, P, Rng, TILE, PITCH, FACINGS, ANGLES, LAYERS, WHITE, TAU, hex,
} from "../../src/core/index.js";
import { PALETTES, colorsOf } from "../../src/iso/palettes.js";
import { ROOT, allIds } from "./fxlib.mjs";
import { apart, oklab, oklch } from "./oklab.mjs";
import { ISO_DIR, loadIso, renderIso, isoSheets, megabytes, stageOf } from "./isolib.mjs";
import { lay } from "./light.mjs";
import { commitOf, unpacked } from "./base.mjs";
import { hasWildgrave, sceneNumbers, gamePalette, groundTop, colorRules, WILDGRAVE } from "./wildgrave.mjs";

const near = (a, b, d) => Math.abs(a - b) <= d;
const deg = (r) => (r * 180) / Math.PI;
/** The budget of docs/QUARTER_VIEW.md in the graphics card, in MB: for all effects together, and for one that reaches `radius` cells (0: it stays on a body). */
const TOTAL_MB = 96, mostMb = (radius) => (radius > 2.5 ? 16 : radius > 0 ? 7 : 5);
const LONGEST = 2; // seconds a one-shot may last with its afterglow

export async function verify({ base, quick }) {
  let failed = 0;
  const say = (what, errors, note = "") => {
    if (errors.length) failed++;
    console.log(`${errors.length ? "FAIL" : "ok  "}  ${what}${note ? `: ${note}` : ""}${errors.slice(0, 6).map((e) => `\n        ${e}`).join("")}`);
  };
  if (hasWildgrave()) say("numbers match Wildgrave", numbers(), WILDGRAVE);
  else say("numbers match Wildgrave", [`not checked: no Wildgrave at ${WILDGRAVE} (set WILDGRAVE_DIR)`]);
  for (const [what, test] of Object.entries(geometry)) say(what, test());
  say("palettes keep to the game's rules", palettes(), Object.entries(PALETTES).map(([n]) => `${n} ${colorsOf(n).length}`).join(", "));
  // the effects, each in a thread of its own, on half of the machine's cores
  const ids = ["_calibrate", ...allIds(ISO_DIR)], left = [...ids], found = {}, names = Object.keys(PALETTES);
  const work = async () => {
    for (let id; (id = left.shift()); )
      found[id] = await new Promise((done) => new Worker(fileURLToPath(import.meta.url), { workerData: { check: id, palette: names[ids.indexOf(id) % names.length] } }).once("message", done).once("error", (e) => done({ errors: [e.message] })));
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.floor(availableParallelism() / 2)) }, work));
  for (const id of ids) say(id, found[id].errors, found[id].note);
  const all = ids.reduce((n, id) => n + (id[0] === "_" ? 0 : found[id].mb ?? 0), 0);
  say("all of them fit into the graphics card", all > TOTAL_MB ? [`they take ${all.toFixed(1)} MB`] : [], `${all.toFixed(1)} of ${TOTAL_MB} MB`);
  if (quick) console.log("--    side view: skipped (--quick)");
  else {
    const { errors, note } = await sideView(base);
    say(`side view equals ${base}`, errors, note);
  }
  console.log(failed ? `${failed} check(s) failed` : "all good");
  return failed ? 1 : 0;
}

function numbers() {
  const n = sceneNumbers(), errors = [];
  if (n.half[0] * 2 !== TILE[0] || n.half[1] * 2 !== TILE[1]) errors.push(`tile ${TILE} here, ${n.half.map((v) => v * 2)} there`);
  if (!near(deg(PITCH), n.pitch, 1e-9)) errors.push(`pitch ${deg(PITCH)} here, ${n.pitch} there`);
  if (!near(Math.sin(PITCH), TILE[1] / TILE[0], 1e-9)) errors.push("the tile's shape doesn't match the camera's pitch");
  for (const [what, list] of [["facings", n.facings], ["the knight's rows", n.rows]]) if (list.join() !== FACINGS.join()) errors.push(`${what} there: ${list}`);
  // a cell's corner lands where to_screen puts it: ((x - y) * half width, (x + y) * half height)
  for (const [x, y] of [[1, 0], [0, 1], [3.5, -2], [-4, 7.25]]) {
    const u = cells(1) / Math.SQRT2, s = project((x - y) * u, (x + y) * u), t = [(x - y) * n.half[0], (x + y) * n.half[1]];
    if (!near(s[0], t[0], 1e-6) || !near(s[1], t[1], 1e-6)) errors.push(`cell ${x}, ${y} lands on ${s} here, ${t} there`);
  }
  return errors;
}

// ---- what the painter draws, measured from its pixels
const S = 700, O = 350, sheet = createFrame(S, S);
function pixels(draw, dir = "omni") {
  const p = isoPainterFor(clearFrame(sheet)).begin(O, O, viewOf(dir)), out = [];
  draw(p);
  sheet.color.forEach((c, i) => c && out.push([(i % S) - O, Math.floor(i / S) - O]));
  return out;
}
const span = (px, k) => [Math.min(...px.map((q) => q[k])), Math.max(...px.map((q) => q[k])) + 1];
const geometry = {
  "a circle of n cells is the ground's ellipse"() {
    const errors = [];
    for (const n of [0.35, 1, 2.5, 4]) {
      const r = cells(n);
      for (const [what, px] of [["hoop", pixels((p) => p.hoop(r, WHITE))], ["disc", pixels((p) => p.floor().circle(0, 0, r, WHITE))]]) {
        const [x0, x1] = span(px, 0), [y0, y1] = span(px, 1);
        if (![[x0, -r], [x1, r], [y0, -r / 2], [y1, r / 2]].every(([v, w]) => near(v, w, 1))) errors.push(`${what} of ${n} cells spans ${[x0, x1, y0, y1]}, not ${r.toFixed(1)} x ${(r / 2).toFixed(1)}`);
      }
    }
    return errors;
  },
  "a hoop is one unbroken pixel wide"() {
    const errors = [];
    for (let r = 6; r < 300; r += 2.7) {
      const px = pixels((p) => p.hoop(r, WHITE)), on = new Set(px.map(([x, y]) => y * 9999 + x)), has = (x, y) => on.has(y * 9999 + x);
      const loose = px.filter(([x, y]) => [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]].filter(([a, b]) => has(x + a, y + b)).length < 2);
      const thick = px.filter(([x, y]) => has(x + 1, y) && has(x, y + 1) && has(x + 1, y + 1));
      if (loose.length || thick.length) errors.push(`radius ${r.toFixed(1)}: ${loose.length} gaps, ${thick.length} thick spots`);
    }
    return errors;
  },
  "all 8 and 16 directions point the right way"() {
    const errors = [];
    [...FACINGS, ...ANGLES].forEach((dir) => {
      const v = viewOf(dir), want = ANGLES.includes(dir) ? ANGLES.indexOf(dir) * 22.5 : deg(Math.atan2(Math.sin(v.theta) / 2, Math.cos(v.theta)));
      for (const [what, draw, len] of [
        ["along", (p) => p.along().beam(20, 0, 200, 0, 3, WHITE), 180 * v.squash], ["aim", (p) => p.aim().beam(20, 0, 200, 0, 3, WHITE), 180],
        ["facing", (p) => p.facing().beam(20, 0, 200, 0, 8, WHITE), 180 * v.squash],
      ]) {
        const px = pixels(draw, dir), far = px.reduce((m, q) => (Math.hypot(...q) > Math.hypot(...m) ? q : m)), close = px.reduce((m, q) => (Math.hypot(...q) < Math.hypot(...m) ? q : m));
        const mid = px.reduce((m, q) => [m[0] + (q[0] + 0.5) / px.length, m[1] + (q[1] + 0.5) / px.length], [0, 0]), off = deg(Math.atan2(mid[1], mid[0])) - want;
        if (Math.abs(((off + 540) % 360) - 180) > 0.6) errors.push(`${dir} ${what} points ${off.toFixed(1)} degrees off`);
        if (!near(Math.hypot(...far) - Math.hypot(...close), len, 9)) errors.push(`${dir} ${what} is ${(Math.hypot(...far) - Math.hypot(...close)).toFixed(0)} px long, not ${len.toFixed(0)}`);
      }
      // the right hand: a quarter turn clockwise as seen from above
      const [a, b] = v.at(0, 1);
      if (!near(a, -Math.sin(v.theta), 1e-9) || !near(b, Math.cos(v.theta), 1e-9)) errors.push(`${dir}: the right hand is on the wrong side`);
    });
    return errors;
  },
  "dots and lines stay 1 px in every plane"() {
    const errors = [];
    for (const dir of dirNames(8))
      for (const plane of ["stand", "floor", "facing", "aim", "along"]) {
        const dot = pixels((p) => p[plane]().dot(31.4, 12.7, WHITE), dir).length, line = pixels((p) => p[plane]().line(10, 5, 90, 5, WHITE), dir);
        const w = span(line, 0), h = span(line, 1);
        if (dot !== 1) errors.push(`${dir} ${plane}: a dot covers ${dot} px`);
        if (line.length !== Math.max(w[1] - w[0], h[1] - h[0])) errors.push(`${dir} ${plane}: a line isn't 1 px wide`);
      }
    return errors;
  },
  "thrown grit rises, lands on the ellipse and sorts into back and front"() {
    const errors = [], ps = new GroundParticles({ rng: new Rng(1), gravity: 2 }), n = 32;
    for (let i = 0; i < n; i++) ps.toss(P.GRIT, [0, 0, 0], [Math.cos((i / n) * TAU) * 200, Math.sin((i / n) * TAU) * 200, 300], 9, WHITE, 1);
    const at = () => pixels((p) => ps.draw(p.stand()));
    for (let t = 0; t < 0.1; t += 1 / 120) ps.update(1 / 120);
    if (at().some(([, y]) => y > -5)) errors.push("it doesn't rise");
    ps.R.chance = () => false; // no bounce: they stay where they land
    for (let t = 0; t < 1; t += 1 / 120) ps.update(1 / 120);
    const px = at(), r = Math.max(...px.map(([x]) => Math.abs(x)));
    for (const [x, y] of px) if (!near(Math.hypot(x + 0.5, (y + 0.5) * 2) / r, 1, 0.05)) errors.push(`grit lands at ${x}, ${y}, off the ellipse of ${r}`);
    if (pixels((p) => ps.draw(p.stand(), "back")).some(([, y]) => y > 0) || pixels((p) => ps.draw(p.stand(), "front")).some(([, y]) => y < -1)) errors.push("back and front are mixed up");
    return errors;
  },
  "listed glows look like the painted ones, on the ground and upright"() {
    const p = isoPainterFor(clearFrame(sheet)).begin(O, O, viewOf()), list = (p.lamps = []), img = { w: S, h: S, data: new Uint8ClampedArray(S * S * 4) };
    p.floor([30, 40, 0]).glow(0, 0, 120, hex("#f28e2b"), 0.5);
    p.stand([-50, 10, 60]).glow(3, 4, 40, hex("#78aee6"), 0.8);
    lay(img, { lamps: { omni: [list] } }, "omni", 0, O, O);
    let most = 0;
    for (let i = 0; i < S * S; i++) for (let c = 0; c < 3; c++) most = Math.max(most, Math.abs(((sheet.light[i] >>> (8 * c)) & 255) - img.data[i * 4 + c]));
    p.glowRing(0, 0, 50, 10, WHITE, 0.5);
    return [...(list.length !== 2 ? [`${list.length} glows listed, not 2`] : []), ...(most > 2 ? [`they differ by up to ${most} of 255`] : []), ...(list.more ? [] : ["light that is no round glow goes unnoticed"])];
  },
};

// ---- the palettes of src/iso/palettes.js, against the rules of docs/QUARTER_VIEW.md
function palettes() {
  if (!hasWildgrave()) return ["not checked: no Wildgrave"];
  const errors = [], rules = colorRules(), ground = groundTop(), white = Math.min(...rules.whitest.map((c) => apart(c, rules.hit[0])));
  for (const [name, pal] of Object.entries(PALETTES)) {
    const all = colorsOf(name), say = (e) => errors.push(`${name}: ${e}`), L = pal.main.map((c) => oklab(c)[0]);
    if (all.length > rules.most) say(`${all.length} colours, more than ${rules.most}`);
    if (!all.every((c) => /^#[0-9a-f]{6}$/.test(c))) say("colours are written #rrggbb, in small letters");
    if (pal.main.length !== 5) say("main has five steps");
    for (const [k, ramp] of Object.entries(pal)) if (Array.isArray(ramp) && ramp.some((c, i) => i && oklab(c)[0] <= oklab(ramp[i - 1])[0])) say(`${k} doesn't run from dark to bright`);
    // brighter than the ground from the middle on, and at the top as bright as the game wants its effects
    if (L[2] <= ground) say(`the middle of main (${L[2].toFixed(2)}) is no brighter than the ground (${ground.toFixed(2)})`);
    if (L[4] < rules.bright) say(`main ends at ${L[4].toFixed(2)}, below ${rules.bright}`);
    const turn = Math.abs(((oklch(pal.main[0])[2] - oklch(pal.main[3])[2] + 540) % 360) - 180);
    if (turn < 15) say(`the shadow of main has the hue of its light (${turn.toFixed(0)} degrees apart)`);
    for (const c of all) {
      const [, C, h] = oklch(c);
      if (C >= rules.chroma && h >= rules.hue[0] && h <= rules.hue[1]) say(`${c} is the red that shows an enemy's reach`);
      if (apart(c, rules.hit[0]) < white - 1e-3) say(`${c} is whiter than ${rules.whitest.join(" and ")}`);
      for (const d of [...rules.enemy, ...rules.player]) if (apart(c, d) < 0.03) say(`${c} can hardly be told from ${d}, which is taken`);
    }
  }
  return errors;
}
/** In a palette of its own, an effect has only colours of that palette, and every pixel where it was. */
function recolored(plain, r, name) {
  const palette = new Set(colorsOf(name)), used = new Set(), errors = [];
  let moved = plain.w !== r.w || plain.h !== r.h || plain.n !== r.n ? 1 : 0;
  if (!moved) for (const l of plain.layers) for (const d of plain.dirs) plain.frames[l][d].forEach((f, k) => {
    const g = r.frames[l][d][k];
    for (let i = 0; i < f.length; i += 4) {
      if (f[i + 3] !== g[i + 3]) moved++;
      if (g[i + 3]) used.add((g[i] << 16) | (g[i + 1] << 8) | g[i + 2]);
    }
  });
  const wrong = [...used].map((c) => "#" + c.toString(16).padStart(6, "0")).filter((c) => !palette.has(c));
  if (moved) errors.push(`palette ${name}: ${moved} px are not where they were`);
  if (wrong.length) errors.push(`palette ${name}: other colours too: ${wrong.slice(0, 5).join(", ")}`);
  return errors;
}

// ---- one effect, as it would be exported
async function effect(id, palette) {
  const errors = [], fx = await loadIso(id), { meta, iso } = fx.mod, dirs = iso.dirs ?? 1, own = id !== "_calibrate";
  if (/Math\.random/.test(readFileSync(fx.file, "utf8"))) errors.push("uses Math.random: use a seeded Rng");
  for (const v of Object.values(stageOf(fx.mod))) if (!Array.isArray(v) || v.length !== 2 || !v.every(Number.isInteger)) throw new Error("iso.size and iso.origin must be [x, y] in whole pixels");
  const unknown = Object.keys(fx.mod.create({ ...meta.options, seed: 1 }, viewOf(dirNames(dirs)[0]))).filter((k) => !["update", "light", ...LAYERS].includes(k));
  if (unknown.length) errors.push(`create returns ${unknown}: layers are ${LAYERS.join(", ")} and light`);
  const r = renderIso(fx, { dirs, seed: 1 });
  let spill = r.spill;
  for (const seed of [2, 3]) spill = Math.max(spill, renderIso(fx, { dirs, seed }).spill);
  if (spill) errors.push(`${spill} px fall outside iso.size: grow it`);
  if (!meta.loop && r.index.length > Math.ceil(meta.duration * 12 - 1e-6)) errors.push("still draws at the end of its duration");
  const sheets = isoSheets(fx, r), mb = megabytes(sheets);
  errors.push(...packed(r, sheets));
  if (own) {
    errors.push(...drawnForTheGame(r, iso.soft), ...reaches(fx, r), ...recolored(r, renderIso(fx, { dirs, seed: 1, palette }), palette));
    if (!r.light) errors.push("has no light");
    if (mb > mostMb(r.radius)) errors.push(`takes ${mb.toFixed(1)} MB, more than ${mostMb(r.radius)}`);
    if (!meta.loop && meta.duration > LONGEST) errors.push(`lasts ${meta.duration} s, more than ${LONGEST}`);
    if (iso.tail && !iso.soft) errors.push("an afterglow (iso.tail) is for effects that may be translucent (iso.soft)");
    if (iso.tail > 0.6 + 1e-9) errors.push(`the part that tells of the hit lasts ${iso.tail} s, more than 0.6`);
  }
  // a loop's last step is like its others
  if (meta.loop && r.n > 2)
    for (const l of r.layers) {
      const f = r.frames[l][r.dirs[0]], step = (a, b) => a.reduce((n, v, i) => n + (i % 4 === 3 && Math.abs(v - b[i]) > 60), 0);
      const steps = f.slice(1).map((v, i) => step(f[i], v)).sort((a, b) => a - b), seam = step(f[r.n - 1], f[0]);
      if (seam > Math.max(12, 2 * steps[Math.floor(steps.length * 0.9)])) errors.push(`${l}: the loop has a seam (${seam} px change)`);
    }
  const s = r.index.length / 12;
  return { errors, mb, note: `${r.dirs.length} x ${r.n} frames in ${s.toFixed(2)} s, ${r.layers.join(" ")}${r.light ? (r.light.lamps ? " + listed light" : " + light") : ""}, ${mb.toFixed(2)} MB` };
}
if (!isMainThread && workerData?.check) parentPort.postMessage(await effect(workerData.check, workerData.palette));

/** Put together from its sheet again, every frame is what it was. */
function packed(r, sheets) {
  const errors = [], lit = r.light?.frames;
  for (const [s, of, layers] of [[sheets[0], r, r.layers], ...(lit ? [[sheets[1], { ...r.light, frames: { light: lit } }, ["light"]]] : [])]) {
    const m = s.json.meta.wildgrave, img = s.data;
    if (s.json.frames.length !== layers.length * r.dirs.length * r.n || m.durations_ms.length !== r.n || m.pivot.x !== of.pivot[0] || m.pivot.y !== of.pivot[1]) errors.push(`${s.name}: the numbers of the sheet don't match the frames`);
    let k = 0, wrong = 0;
    for (const l of layers) for (const d of r.dirs) for (const f of of.frames[l][d]) {
      const { frame: q, spriteSourceSize: at } = s.json.frames[k++], back = new Uint8ClampedArray(of.w * of.h * 4);
      for (let y = 0; y < q.h; y++) back.set(img.subarray(((q.y + y) * s.w + q.x) * 4, ((q.y + y) * s.w + q.x + q.w) * 4), ((at.y + y) * of.w + at.x) * 4);
      for (let i = 0; i < f.length; i += 4) for (let c = 0; c < (m.blend === "add" ? 3 : 4); c++) if (Math.abs(f[i + c] - back[i + c]) > (m.blend === "add" ? 2 : 0) && (m.blend === "add" || f[i + 3] || back[i + 3])) wrong++;
    }
    if (wrong) errors.push(`${s.name}: ${wrong} values come back different from the sheet`);
  }
  return errors;
}

/** Every pixel has a colour of the game's palette, and only a skill's, an ultimate's or an explosion's (soft) may be translucent. */
function drawnForTheGame(r, soft) {
  if (!hasWildgrave()) return ["colours not checked: no Wildgrave"];
  const palette = gamePalette(), wrong = new Map();
  let faint = 0;
  for (const l of r.layers)
    for (const d of r.dirs)
      for (const f of r.frames[l][d])
        for (let i = 0; i < f.length; i += 4) {
          if (!f[i + 3]) continue;
          if (f[i + 3] < 255) faint++;
          const c = "#" + [f[i], f[i + 1], f[i + 2]].map((v) => v.toString(16).padStart(2, "0")).join("");
          if (!palette.has(c)) wrong.set(c, (wrong.get(c) ?? 0) + 1);
        }
  const errors = [];
  if (faint && !soft) errors.push(`${faint} half-transparent px, without iso.soft`);
  if (!faint && soft) errors.push("iso.soft, but nothing is translucent");
  if (wrong.size) errors.push(`${wrong.size} colours outside the game's palette: ${[...wrong].slice(0, 5).map(([c, n]) => `${c} (${n} px)`).join(", ")}`);
  return errors;
}

/** An effect with a radius reaches exactly that far on the ground, at its own radius and at others. */
function reaches(fx, r) {
  const own = fx.mod.meta.options?.radius, errors = [];
  if (!own) return errors;
  for (const n of [own, own * 0.6, own * 1.5]) {
    const q = n === own ? r : renderIso(fx, { options: { radius: n } }), want = cells(n), x = [0, 0], y = [0, 0];
    if (q.spill) errors.push(`radius ${n.toFixed(1)}: ${q.spill} px fall outside iso.size`);
    if (!near(q.radius, n, 1e-9)) errors.push(`radius ${n.toFixed(1)}: the sheet says ${q.radius}`);
    for (const f of q.frames.ground.omni)
      for (let i = 3; i < f.length; i += 4) {
        if (!f[i]) continue;
        const px = ((i - 3) / 4) % q.w, py = Math.floor(i / 4 / q.w);
        x[0] = Math.min(x[0], px - q.pivot[0]); x[1] = Math.max(x[1], px + 1 - q.pivot[0]);
        y[0] = Math.min(y[0], py - q.pivot[1]); y[1] = Math.max(y[1], py + 1 - q.pivot[1]);
      }
    if (![[-x[0], want], [x[1], want], [-y[0], want / 2], [y[1], want / 2]].every(([v, w]) => near(v, w, 3))) errors.push(`radius ${n.toFixed(1)}: the ground is drawn from ${x[0]}, ${y[0]} to ${x[1]}, ${y[1]}, not ${want.toFixed(0)} x ${(want / 2).toFixed(0)}`);
  }
  return errors;
}

// ---- the side view, pixel for pixel, against another version of this repository
async function sideView(base) {
  const sha = commitOf(base), kept = join(ROOT, ".look", "log", `side-${sha.slice(0, 12)}.json`), here = fingerprints(ROOT);
  let old;
  if (existsSync(kept)) old = JSON.parse(readFileSync(kept, "utf8"));
  else {
    old = await fingerprints(unpacked(base));
    mkdirSync(join(ROOT, ".look", "log"), { recursive: true });
    writeFileSync(kept, JSON.stringify(old));
  }
  const now = await here, ids = Object.keys(old), errors = ids.filter((id) => now[id] !== old[id]).map((id) => (now[id] ? `${id} looks different` : `${id} is gone`));
  if (!ids.length) errors.push("no effects were compared");
  return { errors, note: `${ids.length - errors.length} of ${ids.length} effects identical in every frame` };
}
async function fingerprints(root) {
  // the biggest categories first, one at a time to each worker, on half of the machine's cores
  const dir = join(root, "src", "fx"), out = {}, weigh = (c) => readdirSync(join(dir, c)).length * (["weather", "transitions"].includes(c) ? 3 : 1);
  const cats = readdirSync(dir).filter((c) => !c.startsWith("_") && statSync(join(dir, c)).isDirectory()).sort((a, b) => weigh(b) - weigh(a));
  const work = async () => {
    for (let c; (c = cats.shift()); ) {
      const text = await new Promise((done, fail) => {
        const p = spawn(process.execPath, [join(ROOT, "tools", "lib", "sidehash.mjs"), root, c], { stdio: ["ignore", "pipe", "inherit"] });
        let s = "";
        p.stdout.on("data", (d) => (s += d));
        p.on("close", (code) => (code ? fail(new Error(`side view of ${c} failed`)) : done(s)));
      });
      for (const line of text.trim().split("\n")) out[line.split(" ")[0]] = line.split(" ")[1];
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.floor(availableParallelism() / 4)) }, work));
  return out;
}
