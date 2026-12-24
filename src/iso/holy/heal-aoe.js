// A circle of healing on the ground, for Wildgrave's cleric. The side view's seed, rolling ring, light blades and plus
// signs, laid out over a real circle and played in the time of a basic skill.

import { cells, hex, Rng, clamp, ease, rand, TAU } from "../../core/index.js";
import { meta as side } from "../../fx/holy/heal-aoe.js";
import { HOLY, INK, brokenHoop, inked, isNear, nearness, splinter, stage } from "../_lib.js";

export const meta = { ...side, duration: 7 / 12, fps: 12, options: { palette: HOLY, radius: 3, seed: 6 } };
export const iso = { ...stage(170), dirs: 1, radius: (o) => o.radius };

const F = 1 / 12, ROLL = 0.3; // the ring runs out in this time

/** A plus sign of light, arms L px long and 3 px wide (1 px when thin), lit from the upper left. */
function plus(p, x, y, L, thick, C) {
  const w = thick ? 1 : 0, X = Math.round(x), Y = Math.round(y);
  for (let j = -L; j <= L; j++)
    for (let i = -L; i <= L; i++) {
      if (Math.min(Math.abs(i), Math.abs(j)) > w) continue;
      const rim = thick && (Math.abs(i) === 1 || Math.abs(j) === 1) && i !== 0 && j !== 0;
      p.px(X + i, Y + j, !thick ? C[3] : i === 0 && j === 0 ? C[4] : rim ? (i < 0 || j < 0 ? C[2] : C[1]) : Math.abs(i) + Math.abs(j) === L ? C[2] : C[3]);
    }
}

export function create(o) {
  const C = o.palette.map(hex), R = cells(o.radius), rng = new Rng(o.seed);
  const front = (t) => R * (0.16 + 0.84 * ease.outCubic(clamp(t / ROLL)));
  const passed = (d) => ROLL * (1 - Math.cbrt(1 - clamp((d / R - 0.16) / 0.84, 0, 0.999)));
  // plus signs over the whole disc, evenly spread: a sunflower's seeds, jostled
  const n = Math.round(4.6 * o.radius * o.radius), signs = Array.from({ length: n }, (_, i) => {
    const g = i * 2.39996 + rng.range(-0.25, 0.25), d = R * Math.sqrt((i + 0.9) / (n + 1)) * 0.95;
    return { a: Math.cos(g) * d, b: Math.sin(g) * d, t0: Math.min(F * 2.6, passed(d) + rng.range(0, F * 0.8)), rise: rng.range(18, 40), L: [4, 2, 5, 1, 3, 2][i % 6], thick: i % 2 === 0 };
  });
  let t = 0;
  const frame = () => Math.round(t / F);

  // blades of light standing on the ring as it rolls
  const crest = (p, far) => {
    const u = t / ROLL, r = front(t), k = u < 0.8 ? 1 : 1 - (u - 0.8) / 0.7;
    if (k <= 0) return;
    const m = Math.round(r * 0.16);
    for (let j = 0; j < m; j++) {
      const g = ((j + rand(j, frame(), 2) * 0.9) / m) * TAU;
      if (isNear(g) === far || rand(j, frame(), 1) > 0.75) continue;
      const h = (3 + 15 * rand(j, frame(), 5) ** 2) * k * (0.6 + 0.6 * nearness(g)), w = h > 8 ? 2 : 1;
      p.stand([Math.cos(g) * r, Math.sin(g) * r, 0]);
      for (let i = -w; i <= w; i++) p.line(i, 1, i, -h * (1 - Math.abs(i) / (w + 0.6)), i < 0 ? C[2] : i > 0 ? C[1] : C[4]);
    }
  };
  const rising = (p, far) => {
    for (const s of signs) {
      const age = t - s.t0;
      if (age < 0 || s.b < 0 !== far) continue;
      const u = age / (F * 3.6), h = 6 + s.rise * ease.outCubic(clamp(u));
      if (u >= 1.15) continue;
      p.stand([s.a, s.b, h]);
      if (u < 0.2) plus(p, 0, 0, Math.max(1, s.L - 1), false, C);
      else if (u < 0.85) plus(p, 0, 0, s.L, s.thick, C);
      else for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) splinter(p, x * (s.L + 1), y * (s.L + 1), Math.atan2(y, x), 2, C[3], C[2]); // and bursts
    }
  };

  return {
    update: (dt) => { t += dt; },
    ground(p) {
      const f = frame();
      if (f >= 7) return;
      const r = front(t), u = t / ROLL;
      if (f > 0) inked(p, (q) => {
        const gap = clamp((u - 0.9) / 1.05), w = Math.max(1.5, 13 * (1 - 0.55 * Math.min(1, u)) * (1 - gap * 0.5));
        brokenHoop(q, r, w, [C[4], C[3], C[2], C[1]], { gap, n: 11, seed: 5 + f, lump: 0.42 });
        // an echo rolling after it
        const r2 = front(t - F) * 0.86;
        if (f >= 1 && f < 5) brokenHoop(q, r2, 4, [C[3], C[1]], { gap: 0.25 + 0.16 * f, n: 13, seed: 2 });
      });
      // flecks of light left on the ground, going out one by one
      const m = Math.round(26 * o.radius);
      for (let i = 0; i < m; i++) {
        const g = i * 2.39996 + 1, d = R * Math.sqrt((i + 0.5) / m) * 0.97, age = t - passed(d);
        if (age < 0 || age > F * (1 + 3 * rand(i, 9))) continue;
        const L = 1 + Math.round(3 * rand(i, 7)) - Math.floor(age / F / 2);
        p.floor([Math.cos(g) * d, Math.sin(g) * d, 0]).line(0, 0, Math.max(0, L), 0, rand(i, 8) < 0.4 ? C[3] : C[2]);
      }
      // where the light lands: a splash with long points along the ground
      if (f === 0) inked(p, (q) => {
        const spikes = Array.from({ length: 18 }, (_, i) => { const g = (i / 18) * TAU + 0.1, r1 = R * (i % 2 ? 0.1 : 0.2 + 0.14 * rand(i, o.seed)); return [Math.cos(g) * r1, Math.sin(g) * r1]; });
        q.floor().poly(spikes, C[2]);
        q.floor().poly(spikes.map(([x, y]) => [x * 0.72, y * 0.72]), C[4]);
      });
    },
    back(p) {
      const f = frame();
      // the light that lands on the ground, a shaft thinning from the bottom up
      if (f < 4) {
        const w = [13, 9, 5, 2][f], top = 150 + f * 8, foot = [0, 0, 26, 76][f];
        inked(p, (q) => {
          q.stand();
          q.poly([[-w / 2, -foot], [w / 2, -foot], [w * 0.28, -top], [-w * 0.28, -top]], (x) => (x < -w * 0.24 ? C[2] : x > w * 0.26 ? C[1] : f < 2 ? C[4] : C[3]));
        });
      }
      crest(p, true);
      inked(p, (q) => rising(q, true));
    },
    front(p) {
      crest(p, false);
      inked(p, (q) => rising(q, false));
    },
  };
}
