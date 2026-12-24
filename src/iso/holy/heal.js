// Healing that reaches one ally of Wildgrave's cleric: light opens at the feet, a hoop of it rises round the body and plus
// signs climb after it. The side view's rising rings, pluses and glints, split round the body. Gold, like heal-aoe.

import { hex, Rng, clamp, ease, TAU } from "../../core/index.js";
import { meta as side } from "../../fx/holy/heal.js";
import { HOLY, brokenHoop, burst, inked, plus, splinter } from "../_lib.js";

export const meta = { ...side, duration: 7 / 12, fps: 12, options: { palette: HOLY, width: 50, height: 84, seed: 7 } };
export const iso = { size: (o) => [o.width + 90, o.height + 100], origin: (o) => [o.width / 2 + 45, o.height + 62], dirs: 1, radius: 0, show: { t: 3 / 12 } };

const F = 1 / 12;

export function create(o) {
  const C = o.palette.map(hex), H = o.height, W = o.width / 2, rng = new Rng(o.seed);
  const signs = Array.from({ length: 13 }, (_, i) => {
    const g = i * 2.39996 + 0.7, far = Math.sin(g) < 0;
    return { a: Math.cos(g) * W * rng.range(0.85, 1.3), b: Math.sin(g) * W * rng.range(0.9, 1.2), h: far ? rng.range(0.25, 0.95) * H : rng.range(0.02, 0.32) * H, f0: 1 + (i % 3), rise: rng.range(20, 34), L: [4, 2, 5, 3, 2][i % 5], thick: i % 2 === 0 };
  });
  const glints = Array.from({ length: 22 }, (_, i) => ({ g: i * 2.39996, d: W * rng.range(0.8, 1.35), h: rng.range(0, 0.8) * H, f0: 1 + (i % 5), len: rng.int(3, 8) }));
  let t = 0;
  const frame = () => Math.round(t / F);
  const hoopAt = (f) => H * [0.02, 0.2, 0.46, 0.7, 0.88, 0.98][f];
  const layer = (p, far) => {
    const f = frame(), half = far ? "far" : "near";
    if (f > 6) return;
    inked(p, (q) => {
      // the hoop, and a thinner one following it
      if (f < 6) brokenHoop(q, W * [1.05, 1.2, 1.2, 1.14, 1.06, 0.98][f], [6, 6, 5.5, 4.6, 3.4, 2.2][f], [C[4], C[3], C[2]].map((_, i) => o.palette[4 - i]), { gap: [0, 0, 0.12, 0.3, 0.54, 0.78][f], n: 6, seed: 4 + f, lump: 0.3, at: [0, 0, hoopAt(f)], half });
      if (f > 1 && f < 6) brokenHoop(q, W * 1.05, 2.6, [o.palette[3], o.palette[2]], { gap: 0.3 + 0.13 * (f - 2), n: 5, seed: 9, at: [0, 0, hoopAt(f - 2)], half });
    });
    // light drawn upward after it
    for (const s of glints) {
      const age = f - s.f0, b = Math.sin(s.g) * s.d;
      if (age < 0 || age > 2 || b < 0 !== far) continue;
      p.stand([Math.cos(s.g) * s.d, b, (far ? s.h : s.h * 0.3) + age * 9]);
      const L = Math.max(1, s.len - age * 2);
      p.line(0, 0, 0, L, (v) => (v < 0.4 && age < 2 ? C[4] : v < 0.75 ? C[3] : C[2]));
    }
    inked(p, (q) => {
      for (const s of signs) {
        const age = f - s.f0, u = age / 3.4;
        if (age < 0 || s.b < 0 !== far || age > 4) continue;
        q.stand([s.a, s.b, s.h + s.rise * ease.outCubic(clamp(u))]);
        if (age === 0) plus(q, 0, 0, Math.max(1, s.L - 1), false, C);
        else if (age < 4) plus(q, 0, 0, age === 3 ? Math.max(1, s.L - 1) : s.L, s.thick && age < 3, C);
        else for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) splinter(q, x * (s.L + 1), y * (s.L + 1), Math.atan2(y, x), 2, C[3], C[2]);
      }
    });
  };
  return {
    update: (dt) => { t += dt; },
    ground(p) {
      const f = frame();
      if (f > 4) return;
      inked(p, (q) => {
        const r = W * [0.95, 1.5, 1.75, 1.85, 1.9][f];
        // petals of light opening at the feet, then only their outline breaking up
        if (f < 3) for (const [m, c] of [[1, C[2]], [0.76, C[3]], [0.46, C[4]]]) q.floor().poly(burst(12, (i) => r * m * (i % 2 ? 0.74 : 1) * [1, 1, 0.8][f], [0.5, 0.42, 0.26][f], TAU / 24), c);
        if (f > 0) brokenHoop(q, r, [0, 5, 4, 3, 2][f], [o.palette[4], o.palette[3], o.palette[2]], { gap: [0, 0, 0.28, 0.54, 0.8][f], n: 8, seed: 3 + f, lump: 0.35 });
      });
    },
    back: (p) => layer(p, true),
    front: (p) => layer(p, false),
  };
}
