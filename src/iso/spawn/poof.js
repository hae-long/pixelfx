// A short burst of black smoke round a body: Wildgrave's assassin steps into the dark. The side view's puff with its flash
// and scraps, but the smoke goes round the body, behind it and before it, and covers it for a frame while it fades. No
// little stars: nothing magic is meant. height is the body's, in pixels.

import { hex, Rng, clamp, TAU } from "../../core/index.js";
import { meta as side } from "../../fx/spawn/poof.js";
import { SMOKE, STEEL, billow, brokenHoop, cloud, inked, splinter } from "../_lib.js";

export const meta = { ...side, duration: 6 / 12, fps: 12, options: { palette: SMOKE, glint: STEEL, height: 86, seed: 4 } };
export const iso = { size: (o) => [200, o.height + 110], origin: (o) => [100, o.height + 65], dirs: 1, radius: 0, show: { t: 1 / 12, hero: "assassin" } };

const F = 1 / 12;

export function create(o) {
  const G = o.glint.map(hex), S = o.palette.map(hex), H = o.height, rng = new Rng(o.seed);
  // balls of smoke in three rings, one over the other, swelling out from the body
  const balls = [[0.1, 7, 15], [0.42, 6, 17], [0.84, 6, 16]].flatMap(([h, n, r], k) => Array.from({ length: n }, (_, i) => {
    const g = ((i + 0.5 * (k % 2) + rng.range(-0.15, 0.15)) / n) * TAU;
    return { c: Math.cos(g), s: Math.sin(g), h: h * H + Math.max(0, Math.sin(g)) * 7 * k + rng.range(-5, 5), r: r * rng.range(0.85, 1.15), out: rng.range(26, 38) * (k === 1 ? 1.1 : 1), up: 6 + 16 * k + rng.range(0, 12), n: 4 + ((i + k) % 3), seed: i + k * 9 };
  })).sort((p, q) => p.s - q.s);
  const scraps = Array.from({ length: 16 }, (_, i) => { const g = i * 2.39996; return { c: Math.cos(g), s: Math.sin(g), h: rng.range(0.1, 0.95) * H, v: rng.range(44, 74), len: rng.range(4, 9), last: 2 + (i % 3) }; });
  let t = 0;
  const layer = (p, far) => {
    const f = Math.round(t / F);
    if (f > 5) return;
    for (const b of balls) {
      if (b.s < 0 !== far || f >= b.n) continue;
      const u = f / b.n, d = b.out * [0.36, 0.66, 0.94, 1.08, 1.18, 1.24][f];
      inked(p, (q) => billow(q.stand([b.c * d, b.s * d, b.h + b.up * u * u]), 0, 0, b.r * [0.78, 1, 0.92, 0.8, 0.66, 0.5][f], o.palette, { seed: b.seed, thin: clamp((u - 0.22) * 1.35) }));
    }
    // slivers of it, flung outward
    if (f > 0) inked(p, (q) => {
      for (const s of scraps) {
        if (s.s < 0 !== far || f > s.last) continue;
        const d = 26 + s.v * [0, 0.45, 0.72, 0.88, 0.96][f], y = s.s * 0.5;
        splinter(q.stand([s.c * d, s.s * d, s.h]), 0, 0, Math.atan2(y, s.c), s.len * (1.3 - 0.25 * f), f === 1 ? G[1] : S[2], S[1]);
      }
    });
  };
  return {
    update: (dt) => { t += dt; },
    ground(p) {
      const f = Math.round(t / F);
      if (f < 5) inked(p, (q) => brokenHoop(q, [22, 44, 56, 62, 65][f], [9, 8, 6, 4, 2.5][f], [S[2], S[1]].map((_, i) => o.palette[2 - i]), { gap: [0, 0.12, 0.34, 0.58, 0.8][f], n: 8, seed: 2 + f, lump: 0.4 }));
    },
    back: (p) => layer(p, true),
    front: (p) => layer(p, false),
  };
}
