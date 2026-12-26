// Shared by the effects drawn for Wildgrave: its colours and the way its effects are drawn (docs/WILDGRAVE_VIEW.md). Every pixel
// has a colour of a palette (palettes.js); light comes from the upper left, the near side is the heavier one. Every effect has a
// light of its own, kept apart from the drawing. Only skills, ultimates and explosions (iso.soft) use what is half transparent
// (puff, veil, an alpha); the others are opaque and end by breaking up and shrinking. Files starting with _ are helpers.

import { hex, clamp, camera, cells, rand, noise2, smooth, project, createFrame, clearFrame, isoPainterFor, TAU } from "../core/index.js";
import { tnoise } from "../fx/status/_lib.js";

// Ramps, dark to bright, picked from the game's common palette (docs/production/ASSET_PIPELINE.md there names its source).
// `node tools/iso.mjs verify` checks every pixel of every effect against that palette.
export const INK = hex("#0c1020");
export const HOLY = ["#7c492b", "#c28246", "#f7c53b", "#fff099", "#dce0d8"];
export const FIRE = ["#993824", "#d45a28", "#f28e2b", "#f7c53b", "#fff099"];
export const FROST = ["#172c54", "#254b85", "#3d76b8", "#78aee6", "#dce0d8"];
export const STEEL = ["#254b85", "#6c7c92", "#8e9aab", "#b8c1c7", "#dce0d8"];
export const EARTH = ["#26181f", "#422624", "#5e3726", "#7c492b", "#9c6034", "#c28246"];
export const DUST = ["#5e3726", "#7a4e3e", "#b0775a"];
export const STONE = ["#26181f", "#4a474c", "#736e70", "#a19b97"];
export const SMOKE = ["#181d30", "#262d42", "#4a474c"]; // black: powder smoke, shadow

/** size and origin for an effect that reaches o.radius cells: `above` px of room over the ground, a margin all round. */
export const stage = (above, margin = 24) => {
  const box = (o) => [Math.ceil(cells(o.radius)) + margin, Math.ceil(cells(o.radius) * camera().depth)];
  return { size: (o) => { const [w, h] = box(o); return [w * 2, h * 2 + above + margin]; }, origin: (o) => { const [w, h] = box(o); return [w, h + above]; } };
};
/** How many px the lines of a circle on the ground have: a wide one would look thin with 1. */
export const lineOf = (radius) => (radius > 2 ? 2 : 1);
/** A clean circle on the ground, px thick on the screen all the way round. c and a may be functions of the ground angle. */
export function circleLine(p, r, c, a = 1, px = 1) {
  if (px === 1) return p.hoop(r, c, a);
  const get = (v, g) => (typeof v === "function" ? v(g) : v), steep = 1 / camera().depth;
  p.floor().shade(-r - 1, -r - 1, r + 1, r + 1, (x, y, o) => {
    const d = Math.hypot(x, y);
    if (d > r || d < r - px * steep) return;
    const g = Math.atan2(y, x);
    if (r - d > px * Math.hypot(Math.cos(g), Math.sin(g) * steep)) return;
    o.c = get(c, g); o.a = get(a, g);
  });
}
/**
 * How thick a line lying on the ground has to be at the ground angle g, for a line 1 thick at the sides: `near` times as
 * thick on the screen at the near point and `far` times at the far one, whatever the camera does to the ground. flat: how
 * much its plane is squashed, if it isn't the ground's.
 */
export function heavier(g, near, far, flat = camera().depth) {
  const s = Math.sin(g);
  return 1 + (s > 0 ? (near / flat - 1) * Math.pow(s, 0.8) : -(far / flat - 1) * s);
}
/** The ground angle g is on the near half (toward the viewer). */
export const isNear = (g) => Math.sin(g) >= 0;
/** 0 at the far point of a circle on the ground, 1 at the near one. */
export const nearness = (g) => 0.5 + 0.5 * Math.sin(g);

const scratch = new WeakMap();
/**
 * Draw with a dark edge: what draw(q) paints goes onto p, with ink on the empty pixels under and to the right of it, away
 * from the light, in the effect's option ink or else INK. all: ink on every side; a: how much of it all is there.
 */
export function inked(p, draw, { ink = p.ink ?? INK, all = false, a = 1 } = {}) {
  if (a <= 0) return;
  const { w, h, ox, oy } = p.frame;
  let f = scratch.get(p.frame);
  if (!f) scratch.set(p.frame, (f = createFrame(w, h, ox, oy)));
  const q = isoPainterFor(clearFrame(f)).begin(p.X, p.Y, p.view), C = f.color;
  q.soft = p.soft; q.ink = p.ink;
  draw(q);
  const solid = (i) => C[i] >>> 24 > 127;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (C[i]) p.put(x + ox, y + oy, (C[i] | 0xff000000) >>> 0, (a * (C[i] >>> 24)) / 255);
      else if ((x && solid(i - 1)) || (y && solid(i - w)) || (all && ((x < w - 1 && solid(i + 1)) || (y < h - 1 && solid(i + w))))) p.put(x + ox, y + oy, ink, a);
    }
}

/** 0 where a body w wide and h tall stands at the pivot, 1 away from it; x and y are the screen's. */
export const offBody = (x, y, w = 44, h = 80) => smooth(0.72, 1.05, Math.hypot(x / (w * 0.6), (y + h * 0.52) / (h * 0.58)));
/**
 * Let what draw(q) paints shine by itself: its colours go to the light, k of them, so that it can be seen in the dark. The
 * light lies over the bodies, so what is behind one needs keep = offBody, or it would show through.
 */
export function shining(p, k, draw, keep = () => 1) {
  const { w, h, ox, oy } = p.frame;
  let f = scratch.get(p.frame);
  if (!f) scratch.set(p.frame, (f = createFrame(w, h, ox, oy)));
  const q = isoPainterFor(clearFrame(f)).begin(p.X, p.Y, p.view);
  q.soft = p.soft; q.ink = p.ink;
  draw(q);
  for (let i = 0; i < f.color.length; i++) {
    if (!f.color[i]) continue;
    const x = (i % w) + ox, y = Math.floor(i / w) + oy;
    p.add(x, y, f.color[i], (k * keep(x - p.X, y - p.Y) * (f.color[i] >>> 24)) / 255);
  }
}

/** Where something thrown is after t seconds: at and v are world [a, b, h], g pulls down (px/s²). It stays where it lands. */
export function thrown(at, v, t, g = 1500) {
  const land = (v[2] + Math.sqrt(v[2] * v[2] + 2 * g * at[2])) / g, u = Math.min(t, land);
  return { at: [at[0] + v[0] * u, at[1] + v[1] * u, Math.max(0, at[2] + v[2] * u - (g * u * u) / 2)], v: [v[0], v[1], v[2] - g * u], down: t >= land, since: t - land };
}
/** Fill a shape given by world points [a, b, h]. For what lies in no single plane, or in one seen edge-on. */
export const solid = (p, points, c) => p.stand().poly(points.map((at) => project(...at)), c);
/** The way a world velocity points on the screen, in radians. */
export const heading = (v) => { const [x, y] = project(...v); return Math.atan2(y, x); };

/**
 * A ring on the ground, r out to its edge, made of n pieces that thin out to points. w: how thick it is at the sides (on the
 * screen the near side is half as thick again and the far side half of it, see heavier); gap 0..1 opens the pieces up; cols: outer edge, body, inner edge; seed varies them.
 * at: its centre, to lift it off the ground; belt: it goes round a body instead of lying on the ground; half: "far" or "near"
 * draws only that side of the body.
 */
export function brokenHoop(p, r, w, cols, { gap = 0, n = 9, seed = 0, lump = 0.25, at, belt, half } = {}) {
  if (r < 2 || w <= 0 || gap >= 1) return;
  const C = cols.map(hex), W = w * 3, flat = belt ? 0.5 : camera().depth;
  p[belt ? "belt" : "floor"](at).shade(-r - 1, -r - 1, r + 1, r + 1, (x, y) => {
    const d = Math.hypot(x, y);
    if (d > r || d < r - W || (half && (y < 0 ? "far" : "near") !== half)) return;
    const g = Math.atan2(y, x), f = ((g / TAU + 1 + rand(seed, 3)) % 1) * n, i = Math.floor(f), u = Math.abs(f - i - 0.5) * 2;
    const open = clamp(gap * (0.7 + 0.6 * rand(i, seed, 1))), reach = 1 - open;
    if (u > reach + (gap > 0 ? 0 : 1)) return;
    const taper = gap > 0 ? Math.sqrt(1 - Math.pow(u / Math.max(0.01, reach), 2)) : 1;
    const wave = 1 - lump + lump * Math.sin(g * 5 + seed) * Math.sin(g * 3 + seed * 2.1);
    const th = w * 0.8 * heavier(g, 1.45, 0.5, flat) * wave * taper, q = (r - d) / Math.max(0.01, th);
    if (q > 1) return;
    return C[Math.min(C.length - 1, Math.floor(q * C.length))];
  });
}

/** A splinter flying along ang, its point at local (x, y): a bright line, a darker one on its shaded side. */
export function splinter(p, x, y, ang, len, light, dark) {
  const c = Math.cos(ang), s = Math.sin(ang), flat = Math.abs(c) > Math.abs(s);
  if (len >= 3) p.line(x - c * len + (flat ? 0 : 1), y - s * len + (flat ? 1 : 0), x - c * len * 0.3 + (flat ? 0 : 1), y - s * len * 0.3 + (flat ? 1 : 0), hex(dark));
  p.line(x - c * len * 0.85, y - s * len * 0.85, x, y, hex(light));
}

/**
 * A bank of dust, smoke or mist lying at local (x, y): lumps side by side, about 3r wide and 1.4r high, lit from the upper
 * left. thin 0..1 eats it away from below. cols: dark, body, light.
 */
export function cloud(p, x, y, r, cols, { seed = 0, thin = 0, wide = 1 } = {}) {
  if (r < 1.2) return;
  const lumps = Array.from({ length: 4 }, (_, i) => {
    const u = (i / 3) * 2 - 1;
    return [x + (u * 1.05 + (rand(i, seed, 1) - 0.5) * 0.3) * r * wide, y - r * (0.18 + 0.32 * rand(i, seed, 2)) * (1 - u * u * 0.7), r * (0.62 + 0.3 * rand(i, seed, 3)) * (1 - 0.35 * Math.abs(u)) * (1 - thin * (0.4 + 0.9 * rand(i, seed, 4)))];
  });
  const C = cols.map(hex);
  for (const [a, b, q] of lumps) if (q > 0.7) p.ellipse(a, b, q, q * 0.72, C[0]);
  for (const [a, b, q] of lumps) if (q > 1.4) p.ellipse(a - q * 0.1, b - q * 0.18, q * 0.82, q * 0.52, C[1]);
  for (const [a, b, q] of lumps) if (q > 2.4) p.ellipse(a - q * 0.24, b - q * 0.34, q * 0.46, q * 0.24, C[2]);
}

/** A ball of smoke, about 2r wide and high: the same lumps piled up round (x, y). For what billows instead of lying. */
export function billow(p, x, y, r, cols, { seed = 0, thin = 0 } = {}) {
  if (r < 1.2) return;
  const lumps = Array.from({ length: 7 }, (_, i) => {
    const g = (i / 6) * TAU + rand(seed, 5) * TAU, d = i === 6 ? 0 : r * (0.5 + 0.16 * rand(i, seed, 1));
    return [x + Math.cos(g) * d * 1.12, y + Math.sin(g) * d * 0.8, r * (i === 6 ? 0.68 : 0.36 + 0.24 * rand(i, seed, 3)) * (1 - thin * (0.35 + 0.95 * rand(i, seed, 4)))];
  }).sort((a, b) => b[1] - a[1]); // the low ones first, so each lies in the shade of the next
  const C = cols.map(hex);
  for (const [a, b, q] of lumps) if (q > 0.7) p.ellipse(a, b, q, q * 0.88, C[0]);
  for (const [a, b, q] of lumps) if (q > 1.4) p.ellipse(a - q * 0.08, b - q * 0.12, q * 0.88, q * 0.74, C[1]);
  for (const [a, b, q] of lumps) if (q > 2.6 && b < y - r * 0.05) p.ellipse(a - q * 0.3, b - q * 0.4, q * 0.46, q * 0.2, C[2]);
}

/**
 * A ball of smoke, dust or fire you can see through, radius r: an edge torn by noise, thinner towards it, shaded in the
 * steps of cols (dark to bright) and lit from the upper left. a: how thick it is; flat squashes it, as for dust on the ground.
 */
export function puff(p, x, y, r, cols, { a = 1, seed = 0, flat = 1, rough = 0.75 } = {}) {
  if (r < 1 || a <= 0.01) return;
  const C = cols.map(hex), f = 2.6 / r;
  p.shade(x - r, y - r * flat, x + r, y + r * flat, (px, py, o) => {
    const u = (px - x) / r, v = (py - y) / (r * flat), d = u * u + v * v;
    if (d > 1) return;
    const n = noise2((px - x) * f + seed * 7.3, (py - y) * f - seed * 3.1, seed) * 0.65 + noise2((px - x) * f * 2.3, (py - y) * f * 2.3 + seed, seed + 9) * 0.35;
    const thick = 1 - Math.sqrt(d) + n * rough * 0.5;
    if (thick <= 0.04) return;
    o.c = C[clamp(Math.floor((0.5 - u * 0.42 - v * 0.6 + n * 0.45) * C.length), 0, C.length - 1)];
    o.a = a * smooth(0.04, 0.5, thick);
  });
}
/** Colour lying on the ground out to r, as thick as a(d) says: d 0 in the middle, 1 at the edge; and the ground angle. */
export function veil(p, r, c, a) {
  if (r < 1) return;
  const C = hex(c);
  p.floor().shade(-r, -r, r, r, (x, y, o) => {
    const d = Math.hypot(x, y) / r;
    if (d > 1) return;
    o.a = a(d, Math.atan2(y, x));
    if (o.a > 0.01) o.c = C;
  });
}
/** Light lying on the ground out to r, as strong as k(d, angle) says. */
export function gleam(p, r, c, k) {
  if (r < 1) return;
  const C = hex(c);
  p.floor().shade(-r, -r, r, r, (x, y, o) => {
    const d = Math.hypot(x, y) / r;
    if (d > 1) return;
    o.l = C;
    o.k = k(d, Math.atan2(y, x));
  });
}

/** A tumbling stone of radius r at angle a: flat facets, lit on the upper left. cols: dark, shade, body, light. */
export function boulder(p, x, y, r, a, cols, seed = 0) {
  const C = cols.map(hex), n = 6, at = (i) => { const g = a + (i / n) * TAU, k = r * (0.78 + 0.4 * rand(i % n, seed, 4)); return [x + Math.cos(g) * k, y + Math.sin(g) * k]; };
  for (let i = 0; i < n; i++) {
    const lit = Math.cos(a + ((i + 0.5) / n) * TAU + Math.PI * 0.75);
    p.poly([[x, y], at(i), at(i + 1)], lit > 0.35 ? C[3] : lit > -0.35 ? C[2] : C[1]);
  }
}

/**
 * A crystal standing at local (0, 0): h tall, w wide at the shoulder, its tip leaning lean px. Two facets and a ridge, lit
 * from the left, a dark edge. cols: a ramp of five, dark to bright.
 */
export function gem(p, h, w, lean, cols) {
  if (h < 3) return;
  const C = cols.map(hex), hw = w / 2, s = 0.62, tip = [lean, -h], L = [-hw + lean * s, -h * s], R = [hw + lean * s, -h * s], ridge = [-hw * 0.2 + lean * s, -h * s * 0.94], l0 = [-hw * 0.92, -hw * 0.1], r0 = [hw * 0.92, -hw * 0.1], m0 = [-hw * 0.1, hw * 0.28];
  const shape = [l0, L, tip, R, r0, m0];
  for (const [x, y] of [[1, 0], [0, 1], [-1, 0]]) p.poly(shape.map(([a, b]) => [a + x, b + y]), p.ink ?? INK);
  p.poly([l0, L, ridge, m0], C[3]);
  p.poly([m0, ridge, R, r0], C[1]);
  p.poly([L, tip, ridge], C[4]);
  p.poly([ridge, tip, R], C[2]);
  if (w > 7) p.line(m0[0], m0[1] - h * 0.2, ridge[0], ridge[1], C[4]);
}

/** A plus sign of light, arms L px long and 3 px wide (1 px when thin), lit from the upper left. */
export function plus(p, x, y, L, thick, C) {
  const w = thick ? 1 : 0, X = Math.round(x), Y = Math.round(y);
  for (let j = -L; j <= L; j++)
    for (let i = -L; i <= L; i++) {
      if (Math.min(Math.abs(i), Math.abs(j)) > w) continue;
      const rim = thick && (Math.abs(i) === 1 || Math.abs(j) === 1) && i !== 0 && j !== 0;
      p.px(X + i, Y + j, !thick ? C[3] : i === 0 && j === 0 ? C[4] : rim ? (i < 0 || j < 0 ? C[2] : C[1]) : Math.abs(i) + Math.abs(j) === L ? C[2] : C[3]);
    }
}

/**
 * One flame of a loop D seconds long, its foot at local (0, 0): rows of pixels in nested layers, the tip pulled to a point
 * and swaying. s: { tall, w (half its width), lean, n (its own number) }; C: five colours; k: how big the scene is drawn.
 * Returns the height and the sway of its tip.
 */
export function tongue(p, t, D, s, C, k = 1) {
  const swell = 1 + 0.22 * Math.max(0, Math.cos((t / D) * TAU + s.n)), h = s.tall * swell * (0.9 + 0.22 * tnoise(t, D, 6, s.n)), sway = s.lean + tnoise(t, D, 5, s.n + 3) * 3.4 * k;
  for (const [lw, lh, c, lift] of [[1, 1, C[0], 0], [0.84, 0.84, C[1], 0], [0.62, 0.66, C[2], 1], [0.4, 0.44, C[3], 2], [0.2, 0.24, C[4], 2]]) {
    const top = h * lh;
    for (let r = lift; r <= top; r++) {
      const u = r / Math.max(1, top), belly = Math.min(1, 0.7 + r / (s.w * 2)), half = s.w * lw * belly * Math.pow(1 - u, 1.05) + tnoise(t, D, 9, s.n + 7, r * 0.3) * 0.7 * (1 - u);
      if (half < 0.35) continue;
      const x = sway * u * u * lh + tnoise(t, D, 6, s.n + 5, r * 0.14) * u * 2.2 * k;
      for (let q = Math.round(x - half); q <= Math.round(x + half); q++) p.px(q, -r, c);
    }
  }
  return [h, sway];
}

/**
 * The points of a jagged burst round (0, 0): n spikes, reach(i, angle) how long each is, waist 0..1 how deep the gaps cut.
 * For poly() in any plane.
 */
export const burst = (n, reach, waist = 0.3, turn = 0) =>
  Array.from({ length: n * 2 }, (_, i) => { const g = (i / (n * 2)) * TAU + turn, r = i % 2 ? waist * Math.min(reach((i - 1) / 2, g), reach(((i + 1) / 2) % n, g)) : reach(i / 2, g); return [Math.cos(g) * r, Math.sin(g) * r]; });
