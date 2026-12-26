// A circle of healing on the ground, for Wildgrave's cleric. The side view's seed, rolling ring, light blades, plus signs and
// dew, laid out over a real circle. The ring is out in the time of a basic skill, since the healing is done when the key goes
// down; behind it the floor keeps glowing a while, the signs float up and dew goes on rising out of the light.

import { cells, hex, mix, Rng, clamp, ease, rand, smooth, TAU } from "../../core/index.js";
import { meta as side } from "../../fx/holy/heal-aoe.js";
import { HOLY, brokenHoop, circleLine, gleam, inked, isNear, lineOf, nearness, offBody, plus, shining, stage, veil } from "../_lib.js";

const F = 1 / 12, RUN = 0.3, END = 1.6; // the ring runs out in RUN seconds; at END all is gone
const SHINE = 0.4; // how much of its colour what lies in the dark gives off

export const meta = { ...side, duration: END, fps: 12, options: { palette: HOLY, radius: 3, seed: 6 } };
export const iso = { palette: "cleric", ...stage(170), dirs: 1, radius: (o) => o.radius, soft: true, tail: 7 * F };

export function create(o) {
  const C = o.palette.map(hex), R = cells(o.radius), rng = new Rng(o.seed), px = lineOf(o.radius);
  const front = (t) => R * (0.16 + 0.84 * ease.outCubic(clamp(t / RUN)));
  const passed = (d) => RUN * (1 - Math.cbrt(1 - clamp((d / R - 0.16) / 0.84, 0, 0.999)));
  const n = Math.round(4.6 * o.radius * o.radius), signs = Array.from({ length: n + 14 }, (_, i) => {
    const g = i * 2.39996 + rng.range(-0.25, 0.25), late = i >= n, d = late ? R * Math.sqrt(rng.range(0.03, 0.85)) : R * Math.sqrt((i + 0.9) / (n + 1)) * 0.95;
    return { a: Math.cos(g) * d, b: Math.sin(g) * d, t0: passed(d) + (late ? rng.range(0.25, 0.55) : rng.range(0, 0.1)), life: rng.range(0.62, 1), rise: rng.range(30, 64), L: late ? 1 + (i % 3) : [4, 2, 5, 1, 3, 2][i % 6], thick: !late && i % 2 === 0, sway: rng.range(0, TAU) };
  });
  const dew = Array.from({ length: Math.round(30 * o.radius) }, () => {
    const g = rng.range(0, TAU), d = R * Math.sqrt(rng.range(0.01, 0.94));
    return { a: Math.cos(g) * d, b: Math.sin(g) * d, t0: passed(d) + rng.range(0, 0.6), life: rng.range(0.5, 0.9), up: rng.range(24, 76), sway: rng.range(0, TAU), big: rng.chance(0.3) };
  });
  let t = 0;
  const frame = () => Math.round(t / F);
  const where = (s) => {
    const age = t - s.t0, u = age / s.life;
    return u < 0 || u >= 1 ? null : { u, at: [s.a + Math.sin(age * 3.4 + s.sway) * 3 * u, s.b, 6 + (s.rise ?? s.up) * ease.outQuad(u)], a: Math.min(1, u * 8) * (1 - smooth(0.6, 1, u)) };
  };
  // how bright the ring is: whole while it runs, then it lies there and dims
  const ring = () => (t < RUN ? 1 : 1 - smooth(RUN + 0.1, 1.05, t)), floor = () => 1 - smooth(0.6, END - 0.1, t);
  const crest = (p, far) => {
    const r = front(t), k = t < RUN * 0.8 ? 1 : 1 - (t - RUN * 0.8) / 0.4;
    if (k <= 0) return;
    for (let j = 0, m = Math.round(r * 0.2); j < m; j++) {
      const g = ((j + rand(j, frame(), 2) * 0.9) / m) * TAU;
      if (isNear(g) === far || rand(j, frame(), 1) > 0.75) continue;
      const h = (4 + 20 * rand(j, frame(), 5) ** 2) * k * (0.6 + 0.6 * nearness(g)), w = h > 8 ? 2 : 1;
      p.stand([Math.cos(g) * r, Math.sin(g) * r, 0]);
      for (let i = -w; i <= w; i++) p.line(i, 1, i, -h * (1 - Math.abs(i) / (w + 0.6)), i < 0 ? C[2] : i > 0 ? C[1] : C[4], (v) => k * (1 - v * 0.7));
    }
  };
  const rising = (p, far) => {
    for (const m of dew) {
      const w = where(m);
      if (!w || m.b < 0 !== far) continue;
      p.stand(w.at).dot(0, 0, w.u < 0.5 ? C[4] : C[3], w.a);
      for (let j = 1; j < (m.big ? 6 : 3); j++) p.dot(0, j, C[2], w.a * (1 - j / (m.big ? 6 : 3)));
    }
    for (const s of signs) {
      const w = where(s);
      if (!w || s.b < 0 !== far) continue;
      // a thread of light ties it to the ground while it rises
      if (w.u < 0.5) p.stand([s.a, s.b, 0]).line(0, 0, 0, -w.at[2] * 0.8, C[2], (v) => v * (1 - w.u * 2) * 0.7);
      inked(p, (q) => plus(q.stand(w.at), 0, 0, Math.max(1, Math.round(s.L * ease.outBack(clamp(w.u * 7), 2.4))), s.thick, C), { a: w.a });
    }
  };
  // the light that comes down: a soft shaft with a bright heart, thinning from the bottom up
  const shaft = () => ({ k: 1 - smooth(0.1, 0.62, t), foot: 90 * smooth(0.2, 0.62, t), top: 165 });
  return {
    update: (dt) => { t += dt; },
    ground(p) {
      const r = front(t), k = ring(), dim = floor();
      if (dim <= 0) return;
      // the floor steeped in light, brightest just behind the ring, with rays turning in it
      veil(p, r, C[1], (d) => 0.3 * dim * smooth(0, 0.6, d) * (0.35 + 0.65 * Math.exp(-(t - passed(d * r)) / 0.5)));
      veil(p, r * 0.97, C[2], (d, g) => dim * smooth(0.05, 0.5, d) * (0.15 * Math.exp(-(t - passed(d * r)) / 0.4) + 0.24 * smooth(0.35, 1, Math.cos(g * 9 + t * 0.9)) * d * (1 - smooth(0.72, 1, d))));
      if (t > 0) {
        const u = clamp(t / RUN), w = Math.max(3.5, 15 * (1 - 0.62 * u));
        inked(p, (q) => {
          brokenHoop(q, r, w, [C[4], C[3], C[2], C[1]], { gap: 0, n: 11, seed: 5, lump: 0.34 });
          if (t < RUN + 0.2) brokenHoop(q, front(t - F) * 0.87, 4 * px, [C[3], C[1]], { gap: clamp(0.2 + t * 1.3), n: 13, seed: 2 });
        }, { a: k });
        // what stays of it: a thin circle with a finer one inside
        circleLine(p, R, C[2], 0.8 * dim * smooth(RUN * 0.8, RUN + 0.3, t), px);
        circleLine(p, R * 0.93, C[2], (g) => 0.65 * dim * smooth(RUN, RUN + 0.3, t) * (0.4 + 0.6 * Math.max(0, Math.cos(g * 6 - t * 2))), px);
      }
      if (frame() < 2) inked(p, (q) => {
        const spikes = Array.from({ length: 18 }, (_, i) => { const g = (i / 18) * TAU + 0.1, r1 = R * (i % 2 ? 0.1 : 0.2 + 0.14 * rand(i, o.seed)) * (1 + frame() * 0.25); return [Math.cos(g) * r1, Math.sin(g) * r1]; });
        q.floor().poly(spikes, C[2]);
        q.floor().poly(spikes.map(([x, y]) => [x * 0.72, y * 0.72]), C[4]);
      }, { a: frame() ? 0.6 : 1 });
    },
    back(p) {
      const { k, foot, top } = shaft();
      if (k > 0) {
        p.stand();
        for (const [w, c, a] of [[34, C[2], 0.2], [22, C[2], 0.3], [12, C[3], 0.6], [6, C[4], 0.95]])
          p.shade(-w, -top, w, -foot, (x, y, q) => {
            const v = clamp((-y - foot) / (top - foot)), half = w * (1 - 0.35 * v) * (0.45 + 0.55 * k);
            if (Math.abs(x) > half) return;
            q.c = c;
            q.a = a * k * smooth(0, 0.14, v) * (1 - smooth(0.55, 1, v)) * (1 - (Math.abs(x) / half) ** 2 * 0.6);
          });
      }
      crest(p, true);
      rising(p, true);
    },
    front(p) {
      crest(p, false);
      rising(p, false);
    },
    light(p) {
      const r = front(t), k = ring(), dim = floor(), s = shaft(), G = mix(C[1], C[2], 0.5);
      shining(p, SHINE, (q) => { this.ground(q); this.back(q.stand()); }, offBody);
      gleam(p, r, G, (d) => dim * smooth(0, 0.6, d) * (0.1 * (1 - smooth(0.8, 1, d)) + 0.26 * Math.exp(-(t - passed(d * r)) / 0.32)));
      p.floor().glowRing(0, 0, r, 44, G, 0.16 * dim + 0.42 * k);
      if (s.k > 0) p.stand().glowLine(0, -Math.max(84, s.foot), 0, -150, 46, G, 0.65 * s.k);
      p.stand().glow(0, -20, 120, G, 0.3 * (1 - smooth(0, 0.8, t)));
      for (const q of [...signs, ...dew]) {
        const w = where(q);
        if (w) p.stand(w.at).glow(0, 0, q.L ? 10 + q.L * 3 : q.big ? 9 : 6, C[2], (q.L ? 0.42 : 0.5) * w.a);
      }
    },
  };
}
