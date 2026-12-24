// Shared by the quarter-view effects: Wildgrave's colours and the way its own effects are drawn. Every pixel is opaque
// and in the game's palette: no glow, no dither, no fading. Things end by breaking up and shrinking, light comes from the
// upper left, the near side is the heavier one. Files starting with _ are helpers, not effects.

import { hex, clamp, cells, rand, project, createFrame, clearFrame, isoPainterFor, TAU } from "../core/index.js";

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

/** size and origin for an effect that reaches o.radius cells: `above` px of room over the ground, a margin all round. */
export const stage = (above, margin = 24) => {
  const box = (o) => [Math.ceil(cells(o.radius)) + margin, Math.ceil(cells(o.radius) / 2)];
  return { size: (o) => { const [w, h] = box(o); return [w * 2, h * 2 + above + margin]; }, origin: (o) => { const [w, h] = box(o); return [w, h + above]; } };
};
/** The ground angle g is on the near half (toward the viewer). */
export const isNear = (g) => Math.sin(g) >= 0;
/** 0 at the far point of a circle on the ground, 1 at the near one. */
export const nearness = (g) => 0.5 + 0.5 * Math.sin(g);

const scratch = new WeakMap();
/**
 * Draw with a dark edge: what draw(q) paints goes onto p, with ink on the empty pixels under and to the right of it, away
 * from the light. all: ink on every side.
 */
export function inked(p, draw, { ink = INK, all = false } = {}) {
  const { w, h, ox, oy } = p.frame;
  let f = scratch.get(p.frame);
  if (!f) scratch.set(p.frame, (f = createFrame(w, h, ox, oy)));
  const q = isoPainterFor(clearFrame(f)).begin(p.X, p.Y, p.view), C = f.color;
  draw(q);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (C[i]) p.put(x + ox, y + oy, C[i]);
      else if ((x && C[i - 1]) || (y && C[i - w]) || (all && ((x < w - 1 && C[i + 1]) || (y < h - 1 && C[i + w])))) p.put(x + ox, y + oy, ink);
    }
}

/** Where something thrown is after t seconds: at and v are world [a, b, h], g pulls down (px/s²). It stays where it lands. */
export function thrown(at, v, t, g = 1500) {
  const land = (v[2] + Math.sqrt(v[2] * v[2] + 2 * g * at[2])) / g, u = Math.min(t, land);
  return { at: [at[0] + v[0] * u, at[1] + v[1] * u, Math.max(0, at[2] + v[2] * u - (g * u * u) / 2)], v: [v[0], v[1], v[2] - g * u], down: t >= land, since: t - land };
}
/** The way a world velocity points on the screen, in radians. */
export const heading = (v) => { const [x, y] = project(...v); return Math.atan2(y, x); };

/**
 * A ring on the ground, r out to its edge, made of n pieces that thin out to points. w: thickness on the ground at the
 * sides (the near side is drawn thicker); gap 0..1 opens the pieces up; cols: outer edge, body, inner edge; seed varies them.
 */
export function brokenHoop(p, r, w, cols, { gap = 0, n = 9, seed = 0, lump = 0.25 } = {}) {
  if (r < 2 || w <= 0 || gap >= 1) return;
  const C = cols.map(hex), W = w * 3;
  p.floor().shade(-r - 1, -r - 1, r + 1, r + 1, (x, y) => {
    const d = Math.hypot(x, y);
    if (d > r || d < r - W) return;
    const g = Math.atan2(y, x), f = ((g / TAU + 1 + rand(seed, 3)) % 1) * n, i = Math.floor(f), u = Math.abs(f - i - 0.5) * 2;
    const open = clamp(gap * (0.7 + 0.6 * rand(i, seed, 1))), reach = 1 - open;
    if (u > reach + (gap > 0 ? 0 : 1)) return;
    const taper = gap > 0 ? Math.sqrt(1 - Math.pow(u / Math.max(0.01, reach), 2)) : 1;
    const wave = 1 - lump + lump * Math.sin(g * 5 + seed) * Math.sin(g * 3 + seed * 2.1);
    const th = w * (0.8 + 1.5 * Math.pow(Math.max(0, Math.sin(g)), 0.8)) * wave * taper, q = (r - d) / Math.max(0.01, th);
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
  for (const [x, y] of [[1, 0], [0, 1], [-1, 0]]) p.poly(shape.map(([a, b]) => [a + x, b + y]), INK);
  p.poly([l0, L, ridge, m0], C[3]);
  p.poly([m0, ridge, R, r0], C[1]);
  p.poly([L, tip, ridge], C[4]);
  p.poly([ridge, tip, R], C[2]);
  if (w > 7) p.line(m0[0], m0[1] - h * 0.2, ridge[0], ridge[1], C[4]);
}
