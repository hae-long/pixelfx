// Healing that reaches one ally of Wildgrave's cleric: light opens at the feet, a hoop of it rises round the body and plus
// signs climb after it. The side view's rising rings, pluses and glints, split round the body. Gold, like heal-aoe. The hoop
// is up in half a second; what stays is a warm pool at the feet, the last signs and dew drifting up out of it.

import { deep, hex, mix, Rng, clamp, ease, smooth, TAU } from "../../core/index.js";
import { meta as side } from "../../fx/holy/heal.js";
import { HOLY, brokenHoop, burst, inked, offBody, plus, shining, veil } from "../_lib.js";

const F = 1 / 12, END = 1.25;

export const meta = { ...side, duration: END, fps: 12, options: { palette: HOLY, width: 50, height: 84, seed: 7 } };
export const iso = { palette: "cleric", size: (o) => [o.width + 90, o.height + 130], origin: (o) => [o.width / 2 + 45, o.height + 72], dirs: 1, radius: 0, soft: true, tail: 7 * F, show: { t: 3 / 12 } };

export function create(o) {
  const C = o.palette.map(hex), H = o.height, W = o.width / 2, rng = new Rng(o.seed), G = mix(C[1], C[2], 0.5);
  const signs = Array.from({ length: 20 }, (_, i) => {
    const g = i * 2.39996 + 0.7, far = Math.sin(g) < 0, late = i > 12;
    return { a: Math.cos(g) * W * rng.range(0.85, 1.3), b: deep(Math.sin(g) * W * rng.range(0.9, 1.2)), h: far ? rng.range(0.25, 0.9) * H : rng.range(0.02, 0.3) * H, t0: late ? rng.range(0.34, 0.6) : F * (1 + (i % 3)), life: rng.range(0.5, 0.66), rise: rng.range(22, 38), L: late ? 1 + (i % 3) : [4, 2, 5, 3, 2][i % 5], thick: !late && i % 2 === 0, sway: rng.range(0, TAU) };
  });
  const dew = Array.from({ length: 34 }, (_, i) => {
    const g = i * 2.39996, d = W * rng.range(0.8, 1.5);
    return { a: Math.cos(g) * d, b: deep(Math.sin(g) * d), h: Math.sin(g) < 0 ? rng.range(0, 0.6) * H : 2, t0: rng.range(0.05, 0.6), life: rng.range(0.4, 0.64), rise: rng.range(24, 60), len: rng.int(2, 7), sway: rng.range(0, TAU) };
  });
  let t = 0;
  const where = (s) => {
    const age = t - s.t0, u = age / s.life;
    return u < -1e-6 || u >= 1 ? null : { u, at: [s.a + Math.sin(age * 4 + s.sway) * 2 * u, s.b, s.h + s.rise * ease.outQuad(clamp(u))], a: Math.min(1, 0.4 + u * 6) * (1 - smooth(0.55, 1, u)) };
  };
  const hoopAt = (x) => H * 0.98 * (1 - (1 - clamp(x / 0.46)) ** 1.8);
  // the hoop, and a thinner one following it
  const hoops = (p, half) => {
    const k = 1 - smooth(0.24, 0.52, t), late = t - F * 2;
    if (k > 0) inked(p, (q) => brokenHoop(q, W * (1.05 + 0.17 * Math.sin(clamp(t / 0.46) * 2.4)), 6.2 - 7 * t, [o.palette[4], o.palette[3], o.palette[2]], { gap: 0.9 * smooth(0.12, 0.56, t), n: 6, seed: 4, lump: 0.3, at: [0, 0, hoopAt(t)], belt: true, half }), { a: k });
    if (late >= 0 && late < 0.42) inked(p, (q) => brokenHoop(q, W * 1.05, 2.6, [o.palette[3], o.palette[2]], { gap: 0.3 + late, n: 5, seed: 9, at: [0, 0, hoopAt(late)], belt: true, half }), { a: 0.9 * (1 - smooth(0.1, 0.42, late)) });
  };
  const layer = (p, far) => {
    hoops(p, far ? "far" : "near");
    for (const s of dew) {
      const w = where(s);
      if (!w || s.b < 0 !== far) continue;
      p.stand(w.at);
      for (let j = 0, L = Math.max(1, Math.round(s.len * (1 - 0.6 * w.u))); j <= L; j++) p.dot(0, j, j === 0 ? C[4] : j < L * 0.5 ? C[3] : C[2], w.a * (1 - (0.7 * j) / (L + 1)));
    }
    for (const s of signs) {
      const w = where(s);
      if (w && s.b < 0 === far) inked(p, (q) => plus(q.stand(w.at), 0, 0, Math.max(1, Math.round(s.L * ease.outBack(clamp(0.5 + w.u * 4), 2))), s.thick && w.u > 0.1, C), { a: w.a });
    }
  };
  const dim = () => 1 - smooth(0.45, END - 0.08, t);
  return {
    update: (dt) => { t += dt; },
    ground(p) {
      const f = Math.round(t / F), k = dim(), r = W * (0.95 + 0.75 * ease.outCubic(clamp(t / 0.3)));
      if (k <= 0) return;
      veil(p, r, C[1], (d) => 0.34 * k * (1 - smooth(0.5, 1, d)));
      veil(p, r * 0.96, C[2], (d, g) => k * 0.42 * smooth(0.25, 1, Math.cos(g * 8 + t * 1.4)) * smooth(0.2, 0.6, d) * (1 - smooth(0.7, 1, d)));
      // petals of light opening at the feet, then the ring they leave
      if (f < 4) inked(p, (q) => { for (const [m, c] of [[1, C[2]], [0.76, C[3]], [0.46, C[4]]]) q.floor().poly(burst(12, (i) => r * m * (i % 2 ? 0.74 : 1) * [1, 1, 0.86, 0.8][f], [0.5, 0.42, 0.3, 0.2][f], TAU / 24), c); }, { a: [1, 1, 0.8, 0.35][f] });
      if (f > 0) inked(p, (q) => brokenHoop(q, r, Math.max(1.6, 5.6 - 8 * t), [o.palette[4], o.palette[3], o.palette[2]], { gap: 0.8 * smooth(0.12, 0.55, t), n: 8, seed: 3, lump: 0.35 }), { a: 1 - smooth(0.25, 0.58, t) });
      if (t > 0.2) p.hoop(r, C[2], (g) => 0.75 * k * smooth(0.2, 0.5, t) * (0.55 + 0.45 * Math.cos(g * 4 - t * 3)));
    },
    back: (p) => layer(p, true),
    front: (p) => layer(p, false),
    light(p) {
      const k = dim(), rise = 1 - smooth(0.3, 0.75, t);
      shining(p, 0.4, (q) => { this.ground(q); this.back(q.stand()); }, (x, y) => offBody(x, y, W * 1.9, H));
      p.floor().glow(0, 0, W * 2.8, G, 0.5 * k);
      p.stand([0, 0, H * 0.45]).glow(0, 0, H * 0.85, G, 0.12 * k + 0.22 * rise);
      if (rise > 0) p.stand([0, 0, hoopAt(t)]).glow(0, 0, W * 1.7, G, 0.4 * rise);
      for (const s of [...signs, ...dew]) {
        const w = where(s);
        if (w) p.stand(w.at).glow(0, 0, s.L ? 10 + s.L * 3 : 6, C[2], 0.42 * w.a * (s.b < 0 ? 0.6 : 1));
      }
    },
  };
}
