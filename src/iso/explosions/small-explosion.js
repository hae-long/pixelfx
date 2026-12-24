// A powder jar goes off, for Wildgrave's engineer: an orange flash, points of flame, a shock running out to where it hurts,
// black smoke, earth and shards of iron. The side view's flash, fireball, smoke column, sparks and scorch over a real circle.

import { cells, hex, Rng, clamp, rand, TAU } from "../../core/index.js";
import { meta as side } from "../../fx/explosions/small-explosion.js";
import { EARTH, FIRE, SMOKE, STEEL, billow, boulder, brokenHoop, burst, heading, inked, splinter, stage, thrown } from "../_lib.js";

export const meta = { ...side, duration: 7 / 12, fps: 12, options: { palette: FIRE, smoke: SMOKE, earth: EARTH, iron: STEEL, radius: 1.5, seed: 9 } };
export const iso = { ...stage(150), dirs: 1, radius: (o) => o.radius, show: { t: 1 / 12, at: [96, 30, 0] } };

const F = 1 / 12;

export function create(o) {
  const C = o.palette.map(hex), E = o.earth.map(hex), I = o.iron.map(hex), R = cells(o.radius), k = Math.sqrt(o.radius / 1.5), rng = new Rng(o.seed);
  // the smoke: lumps that swell out of the fire and climb, the high ones behind
  const smoke = Array.from({ length: 13 }, (_, i) => {
    const near = i % 4 === 3, g = near ? rng.range(0.3, 2.8) : -rng.range(0.2, 2.9), d = rng.range(0.12, near ? 0.5 : 0.42);
    return { a: Math.cos(g) * R * d, b: Math.sin(g) * R * d, h: near ? 6 : 16 + 5 * i, up: near ? 10 : rng.range(24, 58), r: near ? rng.range(8, 11) : rng.range(12, 19), f0: near ? 2 : 1 + (i % 3 === 2), n: 4 + (i % 2), s: i };
  }).sort((p, q) => p.b - q.b);
  const shards = Array.from({ length: Math.round(16 * k * k) }, (_, i) => {
    const g = i * 2.39996 + rng.range(-0.3, 0.3), up = rng.range(260, 560), sp = (R * rng.range(0.45, 0.93)) / (up / 750);
    return { at: [Math.cos(g) * 12, Math.sin(g) * 12, 10], v: [Math.cos(g) * sp, Math.sin(g) * sp, up], iron: i % 2 === 0, r: rng.range(2.4, 4.6), len: rng.range(5, 9), a: rng.range(0, TAU), s: i };
  });
  const sparks = Array.from({ length: Math.round(30 * k * k) }, () => {
    const g = rng.range(0, TAU), up = rng.range(120, 520), sp = (R * rng.range(0.4, 0.95)) / (up / 750);
    return { at: [Math.cos(g) * 14, Math.sin(g) * 14, 14], v: [Math.cos(g) * sp, Math.sin(g) * sp, up], len: rng.range(5, 12), last: rng.int(2, 5) };
  });
  let t = 0;
  const frame = () => Math.round(t / F);

  // the fire: a jagged burst in five colours, longest upward; near: the low half that comes toward the viewer
  const fire = (q, f, near) => {
    const size = R * [0.52, 0.8, 0.66][f], lift = [16, 26, 40][f] * k, up = near ? 0.34 : 0.86;
    const ring = (m, s) => burst(13, (i, g) => size * m * (0.62 + 0.38 * rand(i, o.seed + s, 3)) * (Math.sin(g) > 0 ? 0.62 : 1), 0.5, 0.12 + f * 0.17).map(([x, y]) => [x, y * up]);
    q.stand([0, near ? R * 0.12 : 0, near ? 5 : lift]);
    const tones = f === 0 ? [[1, C[3]], [0.8, C[4]]] : f === 1 ? [[1, C[1]], [0.86, C[2]], [0.66, C[3]], [0.42, C[4]]] : [[1, C[0]], [0.84, C[1]], [0.56, C[2]], [0.3, C[3]]];
    for (const [m, c] of tones) q.poly(ring(near ? m * 0.62 : m, f), c);
  };
  const standing = (p, far) => {
    const f = frame();
    if (f > 6) return;
    if (f > 0) for (const s of smoke) {
      const age = f - s.f0, u = age / s.n;
      if (age < 0 || age >= s.n || s.b < 0 !== far) continue;
      inked(p, (q) => billow(q.stand([s.a * (1 + 0.5 * u), s.b * (1 + 0.5 * u), (s.h + s.up * Math.sqrt(u)) * k]), 0, 0, s.r * k * (0.8 + 0.4 * u) * (f === 6 ? 0.62 : 1), age === 0 && f < 3 ? [o.smoke[0], o.palette[0], o.palette[1]] : o.smoke, { seed: s.s, thin: clamp((u - 0.35) * 1.5) }));
    }
    if (f < 3) inked(p, (q) => fire(q, f, !far));
    inked(p, (q) => {
      for (const s of shards) {
        const w = thrown(s.at, s.v, t + F * 0.5);
        if (w.at[1] < 0 !== far || (w.down && w.since > F * 2)) continue;
        q.stand([w.at[0], w.at[1], w.at[2] + 1]);
        if (!s.iron) boulder(q, 0, 0, s.r * k * (f > 5 ? 0.6 : 1), s.a + t * 9, E.slice(1, 5), s.s);
        else splinter(q, 0, 0, w.down ? s.a : heading(w.v), s.len * (f > 5 ? 0.5 : 1), I[f < 3 ? 4 : 3], I[1]);
      }
      for (const s of sparks) {
        const w = thrown(s.at, s.v, t + F * 0.5);
        if (f > s.last || w.down || w.at[1] < 0 !== far) continue;
        splinter(q.stand(w.at), 0, 0, heading(w.v), s.len * (1.2 - 0.17 * f), C[f < 3 ? 4 : f < 4 ? 3 : 2], C[f < 3 ? 2 : 1]);
      }
    });
  };
  return {
    update: (dt) => { t += dt; },
    ground(p) {
      const f = frame();
      if (f > 6) return;
      // the scorch, torn at its edge and eaten away at the end
      const m = [0, 0.5, 0.56, 0.54, 0.48, 0.36, 0.2][f];
      if (m) for (const [z, c, s] of [[1, E[1], 1], [0.76, E[0], 2]]) p.floor().poly(burst(15, (i) => R * m * z * (0.68 + 0.32 * rand(i, o.seed, s)), 0.78), c);
      if (f > 1 && f < 6) for (let i = 0; i < 9; i++) { // embers in it
        const g = i * 2.4, d = R * m * (0.25 + 0.5 * rand(i, 4)), w = 5 * k * (1 - f / 7);
        p.floor().line(Math.cos(g) * d, Math.sin(g) * d, Math.cos(g) * d + w, Math.sin(g) * d + w * (rand(i, 6) - 0.5) * 2, C[f < 4 ? 2 : 1]);
      }
      if (f < 2) inked(p, (q) => {
        q.floor().poly(burst(12, (i) => R * [0.72, 0.86][f] * (0.66 + 0.34 * rand(i, o.seed, 8)), 0.42, 0.1), C[f ? 1 : 2]);
        q.floor().poly(burst(12, (i) => R * [0.56, 0.6][f] * (0.66 + 0.34 * rand(i, o.seed, 8)), 0.46, 0.1), C[f ? 3 : 4]);
      });
      if (f > 0) inked(p, (q) => brokenHoop(q, R * [0, 0.8, 0.95, 1, 1, 1, 1][f], [0, 12, 8, 5.5, 4, 3, 2][f] * k, f < 3 ? [C[4], C[3], C[2]] : f < 5 ? [C[2], C[1]] : [C[1], C[0]], { gap: [0, 0, 0.12, 0.34, 0.56, 0.74, 0.88][f], n: 10, seed: 6 + f, lump: 0.4 }));
    },
    back: (p) => standing(p, true),
    front: (p) => standing(p, false),
  };
}
