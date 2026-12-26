// A short burst of black smoke round a body: Wildgrave's assassin steps into the dark. The side view's puff with its flash
// and scraps, but the smoke goes round the body, behind it and before it, and covers it for a frame. Then it thins out: before
// the body it sinks to the ground, behind it a little hangs in the air. No little stars and hardly any light: nothing magic is
// meant. height is the body's, in pixels.

import { deep, hex, Rng, clamp, ease, smooth, TAU } from "../../core/index.js";
import { meta as side } from "../../fx/spawn/poof.js";
import { SMOKE, STEEL, brokenHoop, inked, puff, splinter } from "../_lib.js";

const F = 1 / 12, END = 1.5;

export const meta = { ...side, duration: END, fps: 12, options: { palette: SMOKE, glint: STEEL, height: 86, seed: 4 } };
export const iso = { palette: "assassin", ramps: { palette: "stuff" }, size: (o) => [230, o.height + 180], origin: (o) => [115, o.height + 78], dirs: 1, radius: 0, soft: true, tail: 6 * F, show: { t: 1 / 12, hero: "assassin" } };

export function create(o) {
  const G = o.glint.map(hex), S = o.palette.map(hex), H = o.height, rng = new Rng(o.seed);
  // balls of smoke in three rings, one over the other, swelling out from the body
  const balls = [[0.1, 8, 19], [0.42, 7, 21], [0.84, 7, 19]].flatMap(([h, n, r], k) => Array.from({ length: n }, (_, i) => {
    const g = ((i + 0.5 * (k % 2) + rng.range(-0.15, 0.15)) / n) * TAU, near = Math.max(0, Math.sin(g));
    return { wide: [1.9, 1.35, 1][k], c: Math.cos(g), s: Math.sin(g), h: h * H + near * 7 * k + rng.range(-5, 5), r: r * rng.range(0.85, 1.15), out: rng.range(30, 44) * (k === 1 ? 1.1 : 1), up: (near > 0.2 ? -0.5 * h * H : 8 + 16 * k) + rng.range(0, 10), life: near > 0.2 ? rng.range(0.42, 0.62) + (k ? 0 : 0.3) : rng.range(0.85, 1.45), seed: i + k * 9 };
  })).sort((p, q) => p.s - q.s);
  const scraps = Array.from({ length: 16 }, (_, i) => { const g = i * 2.39996; return { c: Math.cos(g), s: Math.sin(g), h: rng.range(0.1, 0.95) * H, v: rng.range(52, 84), len: rng.range(4, 9), last: 2 + (i % 3) }; });
  let t = 0;
  const frame = () => Math.round(t / F);
  const far = (d) => 1 - Math.exp(-d / 0.13);
  const layer = (p, back) => {
    const f = frame();
    for (const b of balls) {
      const u = t / b.life;
      if (b.s < 0 !== back || u >= 1) continue;
      const d = b.out * (0.34 + 0.95 * far(t));
      puff(p.stand([b.c * d - 5 * t, deep(b.s * d) * b.wide, Math.max(b.r * 0.4, b.h + b.up * ease.outQuad(u))]), 0, 0, b.r * (0.82 + 0.5 * far(t) + 0.25 * u), o.palette, { a: f < 2 ? 1 : 0.92 * (1 - smooth(0.12, 1, u)), seed: b.seed + u * 0.5, rough: 0.6 + 0.5 * u });
    }
    // slivers of it, flung outward
    if (f > 0 && f < 5) inked(p, (q) => {
      for (const s of scraps) {
        if (s.s < 0 !== back || f > s.last) continue;
        const d = 26 + s.v * [0, 0.45, 0.72, 0.88, 0.96][f], y = s.s * 0.5;
        splinter(q.stand([s.c * d, deep(s.s * d), s.h]), 0, 0, Math.atan2(y, s.c), s.len * (1.3 - 0.25 * f), f === 1 ? G[1] : S[2], S[1]);
      }
    });
  };
  return {
    update: (dt) => { t += dt; },
    ground(p) {
      const r = 20 + 32 * far(t);
      if (t < 0.6) inked(p, (q) => brokenHoop(q, r, Math.max(2, 9.5 - 14 * t), [o.palette[2], o.palette[1]], { gap: 0.8 * smooth(0.04, 0.5, t), n: 8, seed: 2, lump: 0.4 }), { a: 1 - smooth(0.2, 0.55, t) });
    },
    back: (p) => layer(p, true),
    front: (p) => layer(p, false),
    // hardly any: only so much that the smoke has an edge at night, where black on black would show nothing
    light(p) {
      const k = 1 - smooth(0.05, 0.5, t);
      if (k <= 0) return;
      p.stand([0, 0, H * 0.45]).glow(0, 0, H, G[1], 0.13 * k);
      p.floor().glow(0, 0, 76, G[1], 0.12 * k);
      for (const s of scraps) if (frame() > 0 && frame() <= s.last) { const d = 26 + s.v * [0, 0.45, 0.72, 0.88, 0.96][frame()]; p.stand([s.c * d, deep(s.s * d), s.h]).glow(0, 0, 9, G[1], 0.45 * k); }
    },
  };
}
