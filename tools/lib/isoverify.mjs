// The checks behind `node tools/iso.mjs verify`.

import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync, mkdtempSync, readdirSync, statSync } from "node:fs";
import { spawn, execFileSync } from "node:child_process";
import { availableParallelism, tmpdir } from "node:os";
import { join } from "node:path";
import {
  createFrame, clearFrame, isoPainterFor, viewOf, project, cells, dirNames, GroundParticles, P, Rng, TILE, PITCH, FACINGS, ANGLES, LAYERS, WHITE, TAU,
} from "../../src/core/index.js";
import { ROOT, allIds } from "./fxlib.mjs";
import { ISO_DIR, loadIso, renderIso, isoSheet } from "./isolib.mjs";
import { hasWildgrave, sceneNumbers, WILDGRAVE } from "./wildgrave.mjs";

const near = (a, b, d) => Math.abs(a - b) <= d;
const deg = (r) => (r * 180) / Math.PI;

export async function verify({ base, quick }) {
  let failed = 0;
  const say = (what, errors, note = "") => {
    if (errors.length) failed++;
    console.log(`${errors.length ? "FAIL" : "ok  "}  ${what}${note ? `: ${note}` : ""}${errors.slice(0, 6).map((e) => `\n        ${e}`).join("")}`);
  };
  if (hasWildgrave()) say("numbers match Wildgrave", numbers(), WILDGRAVE);
  else say("numbers match Wildgrave", [`not checked: no Wildgrave at ${WILDGRAVE} (set WILDGRAVE_DIR)`]);
  for (const [what, test] of Object.entries(geometry)) say(what, test());
  for (const id of ["_calibrate", ...allIds(ISO_DIR)]) {
    const t0 = performance.now(), { errors, note } = await effect(id).catch((e) => ({ errors: [e.message] }));
    say(id, errors, note && `${note}, ${((performance.now() - t0) / 1000).toFixed(1)} s`);
  }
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
};

// ---- one effect, as it would be exported
async function effect(id) {
  const errors = [], fx = await loadIso(id), { meta, iso } = fx.mod, dirs = iso.dirs ?? 1;
  if (/Math\.random/.test(readFileSync(fx.file, "utf8"))) errors.push("uses Math.random: use a seeded Rng");
  for (const v of [iso.size, iso.origin]) if (!Array.isArray(v) || v.length !== 2 || !v.every(Number.isInteger)) throw new Error("iso.size and iso.origin must be [x, y] in whole pixels");
  const unknown = Object.keys(fx.mod.create({ ...meta.options, seed: 1 }, viewOf(dirNames(dirs)[0]))).filter((k) => !["update", ...LAYERS].includes(k));
  if (unknown.length) errors.push(`create returns ${unknown}: layers are ${LAYERS.join(", ")}`);
  const r = renderIso(fx, { dirs, layers: true, seed: 1 });
  let spill = r.spill;
  for (const seed of [2, 3]) spill = Math.max(spill, renderIso(fx, { dirs, seed }).spill);
  if (spill) errors.push(`${spill} px fall outside iso.size: grow it`);
  if (!meta.loop && r.n > Math.ceil(meta.duration * 12 - 1e-6)) errors.push("still draws at the end of its duration");
  for (const l of r.layers) {
    const { json } = isoSheet(fx, r, l), m = json.meta.wildgrave;
    if (json.frames.length !== r.dirs.length * r.n || m.frame_w !== r.w || m.pivot.x !== r.pivot[0] || m.durations_ms.length !== r.n) errors.push(`${l}: the sheet doesn't match the others`);
  }
  // a loop's last step is like its others
  if (meta.loop && r.n > 2)
    for (const l of r.layers) {
      const f = r.frames[l][r.dirs[0]], step = (a, b) => a.reduce((n, v, i) => n + (i % 4 === 3 && v !== b[i]), 0);
      const steps = f.slice(1).map((v, i) => step(f[i], v)).sort((a, b) => a - b), seam = step(f[r.n - 1], f[0]);
      if (seam > Math.max(12, 2 * steps[Math.floor(steps.length * 0.9)])) errors.push(`${l}: the loop has a seam (${seam} px change)`);
    }
  return { errors, note: `${r.dirs.length} x ${r.n} frames of ${r.w}x${r.h}, ${r.layers.join(" ")}` };
}

// ---- the side view, pixel for pixel, against another version of this repository
async function sideView(base) {
  const git = (...a) => execFileSync("git", a, { cwd: ROOT, encoding: "utf8" }).trim(), sha = git("rev-parse", `${base}^{commit}`);
  // a commit never changes, so its fingerprints are kept
  const kept = join(ROOT, ".look", "log", `side-${sha.slice(0, 12)}.json`), here = fingerprints(ROOT);
  let old;
  if (existsSync(kept)) old = JSON.parse(readFileSync(kept, "utf8"));
  else {
    const dir = mkdtempSync(join(tmpdir(), "pixelfx-base-"));
    try {
      git("archive", "-o", join(dir, "base.tar"), sha, "src", "tools", "package.json");
      execFileSync("tar", ["-xf", "base.tar"], { cwd: dir });
      old = await fingerprints(dir);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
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
