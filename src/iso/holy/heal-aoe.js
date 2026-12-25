// A circle of healing on the ground, for Wildgrave's cleric. The side view's seed, rolling ring, light blades and plus
// signs, laid out over a real circle and played in the time of a basic skill. The long drawing at the end has the side
// view's length, for exports that allow it.

import { cells, hex, mix, Rng, clamp, ease, rand, smooth, TAU } from "../../core/index.js";
import { meta as side } from "../../fx/holy/heal-aoe.js";
import { HOLY, brokenHoop, gleam, inked, isNear, nearness, offBody, plus, shining, splinter, stage, veil } from "../_lib.js";

export const meta = { ...side, duration: 7 / 12, fps: 12, options: { palette: HOLY, radius: 3, seed: 6 } };
export const iso = { ...stage(170), dirs: 1, radius: (o) => o.radius, long: side.duration };

const F = 1 / 12, ROLL = 0.3; // the ring runs out in this time
const SHINE = 0.4; // how much of its colour what lies in the dark gives off

export function create(o, view) {
  if (view.spec.long) return lasting(o);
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
    light(p) {
      const f = frame();
      if (f >= 7) return;
      shining(p, SHINE, (q) => { this.ground(q); this.back(q.stand()); }, offBody);
      const r = front(t), k = [1, 1, 0.9, 0.75, 0.5, 0.28, 0.12][f], G = mix(C[1], C[2], 0.5);
      gleam(p, r, G, (d) => 0.4 * k * Math.exp(-(t - passed(d * r)) / 0.2) * smooth(0, 0.6, d));
      p.floor().glowRing(0, 0, r, 40, G, 0.55 * k);
      p.stand().glowLine(0, -84, 0, -140, 44, G, [0.75, 0.65, 0.42, 0.2, 0.08, 0, 0][f]);
      p.glow(0, -20, 110, G, 0.28 * k);
      for (const s of signs) {
        const u = (t - s.t0) / (F * 3.6);
        if (u >= 0 && u < 1.15) p.stand([s.a, s.b, 6 + s.rise * ease.outCubic(clamp(u))]).glow(0, 0, 9 + s.L * 3, C[2], 0.45 * (1.15 - u));
      }
    },
  };
}

// The side view's time: the ring still leaves at once, since the healing is done when the key goes down, but it rolls slower,
// the floor keeps glowing behind it, the signs float instead of popping and dew goes on rising out of the light.
function lasting(o) {
  const C = o.palette.map(hex), R = cells(o.radius), rng = new Rng(o.seed), RUN = 0.62, END = iso.long;
  const front = (t) => R * (0.16 + 0.84 * ease.outCubic(clamp(t / RUN)));
  const passed = (d) => RUN * (1 - Math.cbrt(1 - clamp((d / R - 0.16) / 0.84, 0, 0.999)));
  const n = Math.round(4.6 * o.radius * o.radius), signs = Array.from({ length: n + 14 }, (_, i) => {
    const g = i * 2.39996 + rng.range(-0.25, 0.25), late = i >= n, d = late ? R * Math.sqrt(rng.range(0.03, 0.85)) : R * Math.sqrt((i + 0.9) / (n + 1)) * 0.95;
    return { a: Math.cos(g) * d, b: Math.sin(g) * d, t0: passed(d) + (late ? rng.range(0.5, 1.2) : rng.range(0, 0.16)), life: rng.range(0.95, 1.45), rise: rng.range(34, 72), L: late ? 1 + (i % 3) : [4, 2, 5, 1, 3, 2][i % 6], thick: !late && i % 2 === 0, sway: rng.range(0, TAU) };
  });
  const dew = Array.from({ length: Math.round(30 * o.radius) }, () => {
    const g = rng.range(0, TAU), d = R * Math.sqrt(rng.range(0.01, 0.94));
    return { a: Math.cos(g) * d, b: Math.sin(g) * d, t0: passed(d) + rng.range(0, 1.2), life: rng.range(0.7, 1.25), up: rng.range(26, 92), sway: rng.range(0, TAU), big: rng.chance(0.3) };
  });
  let t = 0;
  const frame = () => Math.round(t / F);
  const where = (s) => {
    const age = t - s.t0, u = age / s.life;
    return u < 0 || u >= 1 ? null : { u, at: [s.a + Math.sin(age * 3.4 + s.sway) * 3 * u, s.b, 6 + (s.rise ?? s.up) * ease.outQuad(u)], a: Math.min(1, u * 8) * (1 - smooth(0.6, 1, u)) };
  };
  // how bright the ring is: whole while it runs, then it lies there and dims
  const ring = () => (t < RUN ? 1 : 1 - smooth(RUN, 1.75, t)), floor = () => 1 - smooth(0.9, END - 0.25, t);
  const crest = (p, far) => {
    const r = front(t), k = t < RUN * 0.8 ? 1 : 1 - (t - RUN * 0.8) / 0.5;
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
  const shaft = () => ({ k: 1 - smooth(0.12, 0.95, t), foot: 90 * smooth(0.3, 1, t), top: 165 });
  return {
    update: (dt) => { t += dt; },
    ground(p) {
      const r = front(t), k = ring(), dim = floor();
      if (dim <= 0) return;
      // the floor steeped in light, brightest just behind the ring, with rays turning in it
      veil(p, r, C[1], (d) => 0.3 * dim * smooth(0, 0.6, d) * (0.35 + 0.65 * Math.exp(-(t - passed(d * r)) / 0.7)));
      veil(p, r * 0.97, C[2], (d, g) => dim * smooth(0.05, 0.5, d) * (0.15 * Math.exp(-(t - passed(d * r)) / 0.4) + 0.24 * smooth(0.35, 1, Math.cos(g * 9 + t * 0.9)) * d * (1 - smooth(0.72, 1, d))));
      if (t > 0) {
        const u = clamp(t / RUN), w = Math.max(3.5, 15 * (1 - 0.62 * u));
        inked(p, (q) => {
          brokenHoop(q, r, w, [C[4], C[3], C[2], C[1]], { gap: 0, n: 11, seed: 5, lump: 0.34 });
          if (t < RUN + 0.35) brokenHoop(q, front(t - F * 1.4) * 0.87, 4, [C[3], C[1]], { gap: clamp(0.2 + t * 0.7), n: 13, seed: 2 });
        }, { a: k });
        // what stays of it: a thin circle with a finer one inside
        p.hoop(R - 1, C[2], 0.75 * dim * smooth(RUN * 0.8, RUN + 0.3, t));
        p.hoop(R * 0.93, C[2], (g) => 0.6 * dim * smooth(RUN, RUN + 0.4, t) * (0.4 + 0.6 * Math.max(0, Math.cos(g * 6 - t * 1.6))));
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
      gleam(p, r, G, (d) => dim * smooth(0, 0.6, d) * (0.1 * (1 - smooth(0.8, 1, d)) + 0.26 * Math.exp(-(t - passed(d * r)) / 0.42)));
      p.floor().glowRing(0, 0, r, 44, G, 0.16 * dim + 0.42 * k);
      if (s.k > 0) p.stand().glowLine(0, -Math.max(84, s.foot), 0, -150, 46, G, 0.65 * s.k);
      p.stand().glow(0, -20, 120, G, 0.3 * (1 - smooth(0, 1.1, t)));
      for (const q of [...signs, ...dew]) {
        const w = where(q);
        if (w) p.stand(w.at).glow(0, 0, q.L ? 10 + q.L * 3 : q.big ? 9 : 6, C[2], (q.L ? 0.42 : 0.5) * w.a);
      }
    },
  };
}
