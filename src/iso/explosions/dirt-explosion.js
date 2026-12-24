// A stone from Wildgrave's catapult comes down: the ground caves in, jets of soil stand up out of it and clods and broken
// stone fly as far as it hurts. The side view's V of clods, dust plume and crater, thrown out over a real circle; its
// flash of fire is gone, there is no powder in a stone.

import { cells, hex, Rng, clamp, rand, TAU } from "../../core/index.js";
import { meta as side } from "../../fx/explosions/dirt-explosion.js";
import { DUST, EARTH, STONE, billow, boulder, brokenHoop, burst, cloud, inked, stage, thrown } from "../_lib.js";

export const meta = { ...side, duration: 7 / 12, fps: 12, options: { palette: EARTH, dust: DUST, stone: STONE, radius: 1.5, seed: 4 } };
export const iso = { ...stage(170), dirs: 1, radius: (o) => o.radius, show: { t: 2 / 12, at: [96, 30, 0] } };

const F = 1 / 12;

export function create(o) {
  const E = o.palette.map(hex), S = o.stone.map(hex), R = cells(o.radius), k = Math.sqrt(o.radius / 1.5), rng = new Rng(o.seed);
  const front = [0.34, 0.68, 0.88, 0.97, 1, 1, 1];
  // jets of soil round the hole, leaning out of it: clods thrown one after another the same way, so that a jet starts as one
  // mass and pulls apart on its way up; the near ones stay low
  const jets = [[-90, 0.1, 660, 8], [-146, 0.17, 560, 8], [-36, 0.17, 580, 8], [-176, 0.26, 430, 6], [-6, 0.26, 440, 6], [150, 0.3, 300, 5], [32, 0.3, 310, 5], [92, 0.3, 240, 5]].flatMap(([deg, d, up, n], i) => {
    const g = ((deg + rng.range(-8, 8)) / 360) * TAU, c = Math.cos(g), s = Math.sin(g), out = rng.range(60, 105);
    return Array.from({ length: n }, (_, j) => {
      const u = j / (n - 1), v = 0.22 + 0.78 * u;
      return { at: [c * R * d + rng.range(-3, 3), s * R * d, 2], v: [c * out * v + rng.range(-14, 14), s * out * v, up * v * Math.sqrt(k)], r: (10.5 - 6.6 * u) * rng.range(0.85, 1.15) * k, a: rng.range(0, TAU), va: rng.range(-7, 7), s: i * 11 + j, lit: rng.chance(0.4) };
    });
  }).sort((p, q) => p.at[1] - q.at[1]);
  const chunks = Array.from({ length: Math.round(26 * k * k) }, (_, i) => {
    const g = i * 2.39996 + rng.range(-0.3, 0.3), up = rng.range(300, 640), sp = (R * rng.range(0.3, 0.92)) / (up / 750); // lands inside the reach
    return { at: [Math.cos(g) * 12, Math.sin(g) * 12, 6], v: [Math.cos(g) * sp, Math.sin(g) * sp, up], r: i < 7 ? rng.range(4.5, 7) : rng.range(2, 4), a: rng.range(0, TAU), va: rng.range(-11, 11), s: i, soil: i % 3 !== 0 };
  });
  const crumbs = Array.from({ length: Math.round(60 * k * k) }, () => {
    const g = rng.range(0, TAU), up = rng.range(180, 620), sp = (R * rng.range(0.15, 0.95)) / (up / 750);
    return { at: [Math.cos(g) * 10, Math.sin(g) * 10, 4], v: [Math.cos(g) * sp, Math.sin(g) * sp, up], c: rng.int(2, 5), big: rng.chance(0.5) };
  });
  const dust = [
    ...Array.from({ length: Math.round(13 * k) }, (_, i, l = Math.round(13 * k)) => ({ g: ((i + rng.range(0.15, 0.85)) / l) * TAU, q: rng.range(0.74, 0.88), r: rng.range(6, 10), f0: 2 + (i % 2), n: 3 + (i % 2), up: 3 })),
    ...Array.from({ length: 7 }, (_, i) => ({ g: (i / 7) * TAU + 0.3, q: rng.range(0.22, 0.4), r: rng.range(8, 12), f0: 1 + (i % 2), n: 4, up: 5 })),
    ...Array.from({ length: 4 }, (_, i) => ({ g: -Math.PI / 2 + rng.range(-0.9, 0.9), q: 0.14, r: 12 - i, f0: 3, n: 3, up: 26 + i * 15 })), // what hangs where the jets stood
  ].sort((p, q) => Math.sin(p.g) * p.q - Math.sin(q.g) * q.q);
  let t = 0;
  const frame = () => Math.round(t / F);

  const standing = (p, far) => {
    const f = frame();
    if (f > 6) return;
    inked(p, (q) => {
      for (const j of jets) {
        const w = thrown(j.at, j.v, t + F * 0.6), r = j.r * [0.9, 1, 0.95, 0.82, 0.68, 0.5, 0.36][f];
        if (j.at[1] < 0 !== far || (w.down && w.since > F * 0.5) || r < 1.6) continue;
        boulder(q.stand(w.at), 0, 0, r, j.a + j.va * t, j.lit ? E.slice(1, 5) : E.slice(0, 4), j.s);
      }
    });
    for (const d of dust) {
      const age = f - d.f0, u = age / d.n;
      if (age < 0 || age >= d.n || Math.sin(d.g) < 0 !== far) continue;
      const out = R * d.q * (d.q < 0.5 ? 0.7 + 0.7 * u : 0.94 + 0.06 * u);
      inked(p, (q) => (d.q < 0.5 ? billow : cloud)(q.stand([Math.cos(d.g) * out, Math.sin(d.g) * out, d.up * (1 + 0.7 * u)]), 0, 0, d.r * k * (0.8 + 0.45 * u), o.dust, { seed: d.r * 77, thin: clamp((u - 0.25) * 1.5), wide: 0.75 }), { ink: E[1] });
    }
    inked(p, (q) => {
      for (const c of crumbs) {
        const s = thrown(c.at, c.v, t + F * 0.6);
        if (s.at[1] < 0 !== far || (s.down && s.since > F * 1.2) || f > 5) continue;
        q.stand(s.at).px(0, 0, E[c.c]);
        if (c.big) (q.px(1, 0, E[Math.max(1, c.c - 1)]), q.px(0, 1, E[Math.max(1, c.c - 1)]));
      }
      for (const c of chunks) {
        const s = thrown(c.at, c.v, t + F * 0.6), r = c.r * k * (f === 6 ? 0.55 : 1);
        if (s.at[1] < 0 !== far || (f === 6 && c.r < 4.5)) continue;
        boulder(q.stand([s.at[0], s.at[1], s.at[2] + r * 0.6]), 0, 0, r, c.a + c.va * Math.min(t, s.down ? t - s.since : t), c.soil ? E.slice(0, 4) : S, c.s);
      }
    });
  };
  return {
    update: (dt) => { t += dt; },
    ground(p) {
      const f = frame();
      if (f > 6) return;
      inked(p, (q) => brokenHoop(q, R * front[f], [9, 12, 10, 7, 5, 3.5, 2][f] * k, f < 2 ? [E[5], E[4], E[3]] : [E[4], E[3], E[2]], { gap: [0, 0, 0.14, 0.32, 0.5, 0.72, 0.88][f], n: 9, seed: 3 + f, lump: 0.5 }), { ink: E[0] });
      // the hole, its near lip lit; it fills again at the end
      const m = [0.2, 0.34, 0.38, 0.38, 0.36, 0.28, 0.16][f], rim = (z) => Array.from({ length: 16 }, (_, i) => { const g = (i / 16) * TAU, d = R * m * z * (0.84 + 0.32 * rand(i, o.seed, 2)); return [Math.cos(g) * d, Math.sin(g) * d]; });
      p.floor([0, 5 * k, 0]).poly(rim(1.14), E[4]);
      p.floor([0, 2 * k, 0]).poly(rim(1.12), E[3]);
      p.floor().poly(rim(1), E[1]);
      p.floor([0, -3 * k, 0]).poly(rim(0.78), E[0]);
      if (f < 2) inked(p, (q) => { q.floor().poly(burst(11, (i) => R * (f ? 0.72 : 0.6) * (0.6 + 0.4 * rand(i, o.seed, 5)), 0.34), E[3]); q.floor().poly(burst(11, (i) => R * (f ? 0.4 : 0.42) * (0.6 + 0.4 * rand(i, o.seed, 5)), 0.4), E[f ? 1 : 2]); });
    },
    back: (p) => standing(p, true),
    front: (p) => standing(p, false),
  };
}
