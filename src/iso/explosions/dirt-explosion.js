// A stone from Wildgrave's catapult comes down: the ground caves in, jets of soil stand up out of it and clods and broken
// stone fly as far as it hurts. The side view's V of clods, dust plume and crater, thrown out over a real circle; its
// flash of fire is gone, there is no powder in a stone. The blow is over in half a second; the dust hangs a while longer.

import { cells, ease, hex, mix, Rng, clamp, rand, smooth, TAU } from "../../core/index.js";
import { meta as side } from "../../fx/explosions/dirt-explosion.js";
import { DUST, EARTH, STONE, boulder, brokenHoop, burst, inked, puff, shining, stage, thrown, veil } from "../_lib.js";

const F = 1 / 12, END = 1.5;

export const meta = { ...side, duration: END, fps: 12, options: { palette: EARTH, dust: DUST, stone: STONE, radius: 1.5, seed: 4 } };
export const iso = { palette: "engineer", ramps: { palette: "stuff" }, ...stage(180, 40), dirs: 1, radius: (o) => o.radius, soft: true, tail: 7 * F, show: { t: 2 / 12, at: [96, 30, 0] } };

export function create(o) {
  const E = o.palette.map(hex), S = o.stone.map(hex), R = cells(o.radius), k = Math.sqrt(o.radius / 1.5), rng = new Rng(o.seed);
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
  // dust you can see through: rolling out along the ground, over the hole, and what hangs where the jets stood
  const dust = [
    ...Array.from({ length: Math.round(20 * k) }, (_, i, l) => ({ g: ((i + rng.range(0.15, 0.85)) / Math.round(20 * k)) * TAU, from: 0.3, to: rng.range(0.74, 0.92), r: rng.range(12, 18), t0: rng.range(0.04, 0.12), life: rng.range(0.7, 1.2), up: 4, a: 0.6 })),
    ...Array.from({ length: 9 }, (_, i) => ({ g: (i / 9) * TAU + 0.3, from: 0.1, to: rng.range(0.2, 0.42), r: rng.range(14, 20), t0: 0.05 + 0.02 * (i % 3), life: rng.range(0.8, 1.3), up: 8, a: 0.7 })),
    ...Array.from({ length: 9 }, (_, i) => ({ g: -Math.PI / 2 + rng.range(-1.1, 1.1), from: 0.1, to: 0.2, r: rng.range(15, 21), t0: 0.12 + 0.03 * i, life: rng.range(0.8, 1.15), up: 22 + i * 11, a: 0.62 })),
  ].map((d, i) => ({ ...d, n: i, drift: rng.range(3, 9) })).sort((p, q) => Math.sin(p.g) * p.to - Math.sin(q.g) * q.to);
  let t = 0;
  const frame = () => Math.round(t / F);
  const fade = () => 1 - smooth(0.8, END - 0.1, t);

  const standing = (p, far) => {
    const f = frame(), a = fade();
    if (f < 7) inked(p, (q) => {
      for (const j of jets) {
        const w = thrown(j.at, j.v, t + F * 0.6), r = j.r * [0.9, 1, 0.95, 0.82, 0.68, 0.5, 0.36][f];
        if (j.at[1] < 0 !== far || (w.down && w.since > F * 0.5) || r < 1.6) continue;
        boulder(q.stand(w.at), 0, 0, r, j.a + j.va * t, j.lit ? E.slice(1, 5) : E.slice(0, 4), j.s);
      }
    });
    inked(p, (q) => {
      for (const c of chunks) {
        const s = thrown(c.at, c.v, t + F * 0.6), r = c.r * k;
        if (s.at[1] < 0 !== far || (c.r < 4.5 && s.down && s.since > 0.5)) continue;
        boulder(q.stand([s.at[0], s.at[1], s.at[2] + r * 0.6]), 0, 0, r, c.a + c.va * Math.min(t, s.down ? t - s.since : t), c.soil ? E.slice(0, 4) : S, c.s);
      }
    }, { a });
    for (const d of dust) {
      const u = (t - d.t0) / d.life, out = R * (d.from + (d.to - d.from) * ease.outCubic(clamp(u * 1.7)));
      if (u < 0 || u >= 1 || Math.sin(d.g) < 0 !== far) continue;
      const low = d.up < 6;
      puff(p.stand([Math.cos(d.g) * out + d.drift * u, Math.sin(d.g) * out, d.up * (1 + 0.5 * u) + 3]), 0, 0, d.r * k * (0.65 + 0.75 * ease.outQuad(u)), o.dust, { a: d.a * smooth(0, 0.08, u) * (1 - smooth(0.25, 1, u)), seed: d.n + u * 0.4, flat: low ? 0.62 : 0.9 });
    }
    if (f < 6) inked(p, (q) => {
      for (const c of crumbs) {
        const s = thrown(c.at, c.v, t + F * 0.6);
        if (s.at[1] < 0 !== far || (s.down && s.since > F * 1.2)) continue;
        q.stand(s.at).px(0, 0, E[c.c]);
        if (c.big) (q.px(1, 0, E[Math.max(1, c.c - 1)]), q.px(0, 1, E[Math.max(1, c.c - 1)]));
      }
    });
  };
  const spikes = (q, f) => { q.floor().poly(burst(11, (i) => R * (f ? 0.72 : 0.6) * (0.6 + 0.4 * rand(i, o.seed, 5)), 0.34), E[3]); q.floor().poly(burst(11, (i) => R * (f ? 0.4 : 0.42) * (0.6 + 0.4 * rand(i, o.seed, 5)), 0.4), E[f ? 1 : 2]); };
  // the shock: it stops where it hurts
  const shock = (q) => brokenHoop(q, R * [0.34, 0.68, 0.88, 0.97, 1][Math.min(4, frame())], Math.max(2, 12.5 - 17 * t) * k, frame() < 2 ? [E[5], E[4], E[3]] : [E[4], E[3], E[2]], { gap: 0.7 * smooth(0.1, 0.6, t), n: 9, seed: 3, lump: 0.5 });
  return {
    update: (dt) => { t += dt; },
    ground(p) {
      const f = frame(), a = fade();
      if (a <= 0) return;
      veil(p, R * 0.62, E[0], (d) => 0.42 * a * Math.min(1, t * 9) * (1 - smooth(0.5, 1, d))); // soil strewn round the hole
      if (t < 0.7) inked(p, shock, { ink: E[0], a: 1 - smooth(0.26, 0.68, t) });
      // the hole, its near lip lit
      const m = [0.2, 0.34][f] ?? 0.38, rim = (z) => Array.from({ length: 16 }, (_, i) => { const g = (i / 16) * TAU, d = R * m * z * (0.84 + 0.32 * rand(i, o.seed, 2)); return [Math.cos(g) * d, Math.sin(g) * d]; });
      p.floor([0, 5 * k, 0]).poly(rim(1.14), E[4], a);
      p.floor([0, 2 * k, 0]).poly(rim(1.12), E[3], a);
      p.floor().poly(rim(1), E[1], a);
      p.floor([0, -3 * k, 0]).poly(rim(0.78), E[0], a);
      if (f < 2) inked(p, (q) => spikes(q, f));
    },
    back: (p) => standing(p, true),
    front: (p) => standing(p, false),
    // no fire in it: a dull glow of the lit dust, so that where it struck can be seen at night
    light(p) {
      const hot = Math.exp(-t / 0.16), G = mix(E[4], E[5], 0.5);
      if (t < 0.7) shining(p, 0.36 * (1 - smooth(0.2, 0.7, t)), (q) => { inked(q, shock, { ink: E[0] }); if (frame() < 2) spikes(q, frame()); });
      if (t < 0.5) shining(p, 0.3 * (1 - smooth(0.15, 0.5, t)), (q) => standing(q, true));
      p.floor().glow(0, 0, R * 1.8, G, 0.3 * hot);
      p.floor().glow(0, 0, R * 1.35, E[4], 0.24 * (1 - smooth(0.2, 1.1, t)));
      p.stand([0, 0, 40 * k]).glow(0, 0, R * 1.2, G, 0.2 * hot);
    },
  };
}
