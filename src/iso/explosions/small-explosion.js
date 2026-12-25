// A powder jar goes off, for Wildgrave's engineer: an orange flash, points of flame, a shock running out to where it hurts,
// black smoke, earth and shards of iron. The side view's flash, fireball, smoke column, sparks and scorch over a real circle.
// The long drawing at the end has the side view's length: fire that cools into smoke you can see through, embers, small fires.

import { cells, ease, hex, Rng, clamp, rand, smooth, TAU } from "../../core/index.js";
import { meta as side } from "../../fx/explosions/small-explosion.js";
import { EARTH, FIRE, SMOKE, STEEL, billow, boulder, brokenHoop, burst, heading, inked, isNear, puff, shining, splinter, stage, thrown, tongue, veil } from "../_lib.js";

export const meta = { ...side, duration: 7 / 12, fps: 12, options: { palette: FIRE, smoke: SMOKE, earth: EARTH, iron: STEEL, radius: 1.5, seed: 9 } };
export const iso = { ...stage(290, 40), dirs: 1, radius: (o) => o.radius, long: side.duration, show: { t: 1 / 6, at: [96, 30, 0] } };

const F = 1 / 12;

export function create(o, view) {
  if (view.spec.long) return lasting(o);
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
    light(p) {
      const f = frame();
      if (f > 6) return;
      const hot = [1, 0.85, 0.55, 0.3, 0.17, 0.09, 0.04][f];
      if (f < 3) shining(p, 0.4, (q) => { if (f < 2) this.ground(q); inked(q.stand(), (r) => fire(r, f, false)); });
      p.floor().glow(0, 0, R * 2, C[1], 0.8 * hot);
      p.stand([0, 0, 26 * k]).glow(0, 0, R * 1.5, C[2], 0.75 * hot);
      if (f > 0) p.floor().glowRing(0, 0, R * [0, 0.8, 0.95, 1, 1, 1, 1][f], 26, C[1], 0.5 * hot);
      for (const s of sparks) {
        const w = thrown(s.at, s.v, t + F * 0.5);
        if (f <= s.last && !w.down) p.stand(w.at).glow(0, 0, 9, C[2], 0.5);
      }
    },
  };
}

// The side view's time. The blast itself is over as fast as before; what follows is the fire cooling down the colours into
// smoke that rolls up and thins, dust running out along the ground, embers that float, and powder burning where it fell.
function lasting(o) {
  const C = o.palette.map(hex), E = o.earth.map(hex), I = o.iron.map(hex), S = o.smoke.map(hex), R = cells(o.radius), k = Math.sqrt(o.radius / 1.5), rng = new Rng(o.seed), END = iso.long;
  // from white-hot to soot; a puff shows three neighbours of it at a time and slides down as it cools
  const HEAT = [C[4], C[4], C[3], C[2], C[1], C[0], hex("#4a1420"), S[1], S[0]], ASH = [S[0], S[1], S[2], hex("#736e70")];
  const puffs = [
    ...Array.from({ length: 20 }, (_, i) => { const g = i * 2.39996, sp = rng.range(60, 190); return { a: Math.cos(g) * 8, b: Math.sin(g) * 8, h: rng.range(12, 30), va: Math.cos(g) * sp, vb: Math.sin(g) * sp, vh: rng.range(40, 170), r: rng.range(15, 25), cool: rng.range(0.32, 0.62), life: rng.range(1.1, 2), t0: 0 }; }),
    ...Array.from({ length: 13 }, (_, i) => ({ a: rng.range(-14, 14), b: rng.range(-14, 4), h: 24 + i * 3, va: rng.range(-26, 26), vb: rng.range(-20, 8), vh: 90 + i * 17, r: rng.range(19, 29), cool: rng.range(0.4, 0.75), life: rng.range(2.1, 3.3), t0: 0.02 * i })),
  ].map((q, i) => ({ ...q, s: i + 1, drift: rng.range(4, 13) }));
  const dust = Array.from({ length: 22 }, (_, i) => { const g = ((i + rng.range(-0.3, 0.3)) / 22) * TAU; return { g, far: R * rng.range(0.74, 0.96), r: rng.range(12, 19), life: rng.range(1, 1.9), s: i + 40 }; });
  const shards = Array.from({ length: Math.round(18 * k * k) }, (_, i) => {
    const g = i * 2.39996 + rng.range(-0.3, 0.3), up = rng.range(260, 620), sp = (R * rng.range(0.45, 0.95)) / (up / 750);
    return { at: [Math.cos(g) * 12, Math.sin(g) * 12, 10], v: [Math.cos(g) * sp, Math.sin(g) * sp, up], iron: i % 2 === 0, r: rng.range(2.4, 4.6), len: rng.range(5, 9), a: rng.range(0, TAU), s: i };
  });
  const sparks = Array.from({ length: Math.round(46 * k * k) }, () => {
    const g = rng.range(0, TAU), up = rng.range(120, 640), sp = (R * rng.range(0.4, 1.05)) / (up / 750);
    return { at: [Math.cos(g) * 14, Math.sin(g) * 14, 14], v: [Math.cos(g) * sp, Math.sin(g) * sp, up], len: rng.range(6, 14), life: rng.range(0.25, 0.75) };
  });
  const embers = Array.from({ length: Math.round(40 * k * k) }, () => {
    const g = rng.range(0, TAU), d = R * rng.range(0.1, 0.7);
    return { a: Math.cos(g) * d, b: Math.sin(g) * d, h: rng.range(6, 50), up: rng.range(50, 150), sway: rng.range(0, TAU), wide: rng.range(5, 16), t0: rng.range(0.1, 0.6), life: rng.range(1.1, 2.9), n: rng.int(0, 9) };
  });
  // burning powder: thrown out, it goes on burning where it lands
  const fires = Array.from({ length: 6 }, (_, i) => {
    const g = i * 2.39996 + 0.6, up = rng.range(260, 420), d = R * rng.range(0.38, 0.86);
    return { at: [0, 0, 14], v: [(Math.cos(g) * d) / (up / 750), (Math.sin(g) * d) / (up / 750), up], lands: up / 750, burns: rng.range(1.3, 2.7), tall: rng.range(13, 21), w: rng.range(4, 6), lean: rng.range(-2, 2), n: i * 13 + 4 };
  });
  let t = 0;
  const frame = () => Math.round(t / F);
  const gone = (x, drag) => (1 - Math.exp(-drag * x)) / drag;
  const heatOf = (q, age) => clamp(age / q.cool);
  const atOf = (q, age) => [q.a + q.va * gone(age, 3.4) + q.drift * age, q.b + q.vb * gone(age, 3.4), Math.max(q.r * 0.5, q.h + q.vh * gone(age, 2.1) + 13 * age)];
  const fade = () => 1 - smooth(END - 1.3, END - 0.12, t);

  const flash = (q, f, near) => {
    const size = R * [0.52, 0.82][f], up = near ? 0.34 : 0.86;
    const ring = (m, s) => burst(13, (i, g) => size * m * (0.62 + 0.38 * rand(i, o.seed + s, 3)) * (Math.sin(g) > 0 ? 0.62 : 1), 0.5, 0.12 + f * 0.17).map(([x, y]) => [x, y * up]);
    q.stand([0, near ? R * 0.12 : 0, near ? 5 : [16, 26][f] * k]);
    for (const [m, c] of f ? [[1, C[1]], [0.86, C[2]], [0.66, C[3]], [0.42, C[4]]] : [[1, C[3]], [0.8, C[4]]]) q.poly(ring(near ? m * 0.62 : m, f), c);
  };
  // all of it beyond the pivot, though some rolls nearer: what stands this high must not hide the bodies in front of it, and at
  // night the game darkens what is behind them, as it should smoke
  const clouds = (p, only = 1) => {
    const all = [];
    for (const q of puffs) {
      const age = t - q.t0;
      if (age < 0 || age > q.life || (only < 1 && heatOf(q, age) >= only)) continue;
      all.push({ q, at: atOf(q, age), age, u: age / q.life });
    }
    all.sort((x, y) => heatOf(y.q, y.age) - heatOf(x.q, x.age) || x.at[1] - y.at[1]); // the hottest in front
    for (const { q, at, age, u } of all) {
      const heat = heatOf(q, age), r = q.r * k * (0.62 + 0.5 * ease.outCubic(clamp(age / 0.3)) + 0.75 * u), i = Math.min(HEAT.length - 3, Math.floor(heat * (HEAT.length - 2)));
      if (heat < 1) puff(p.stand(at), 0, 0, r, [HEAT[i + 2], HEAT[i + 1], HEAT[i]], { a: 0.96, seed: q.s, rough: 0.9 });
      else puff(p.stand(at), 0, 0, r, ASH, { a: 0.74 * (1 - smooth(0.35, 1, u)), seed: q.s + u * 0.35 });
    }
  };
  const rolling = (p, far) => {
    for (const d of dust) {
      const u = t / d.life, out = d.far * ease.outCubic(clamp(t / (d.life * 0.8)));
      if (u >= 1 || isNear(d.g) === far) continue;
      puff(p.stand([Math.cos(d.g) * out, Math.sin(d.g) * out, 5 + 9 * u]), 0, 0, d.r * k * (0.7 + 0.8 * u), [E[2], E[3], hex("#b0775a")], { a: 0.62 * (1 - smooth(0.25, 1, u)), seed: d.s, flat: 0.6 });
    }
  };
  const flying = (p, far) => {
    inked(p, (q) => {
      for (const s of shards) {
        const w = thrown(s.at, s.v, t + F * 0.5);
        if (w.at[1] < 0 !== far || (w.down && w.since > 1.6)) continue;
        q.stand([w.at[0], w.at[1], w.at[2] + 1]);
        q.fade = w.down ? 1 - smooth(1, 1.6, w.since) : 1;
        if (!s.iron) boulder(q, 0, 0, s.r * k, s.a + Math.min(t, w.down ? t - w.since : t) * 9, E.slice(1, 5), s.s);
        else splinter(q, 0, 0, w.down ? s.a : heading(w.v), s.len, I[t < 0.25 ? 4 : 3], I[1]);
        q.fade = 1;
      }
    });
    for (const f of fires) {
      const w = thrown(f.at, f.v, t);
      if (w.at[1] < 0 !== far) continue;
      if (!w.down) { for (let j = 0; j < 4; j++) { const b = thrown(f.at, f.v, Math.max(0, t - j * 0.022)); p.stand(b.at).circle(0, 0, 3.4 - j * 0.6, C[[4, 3, 2, 1][j]], 1 - j * 0.2); } continue; }
      const left = 1 - w.since / f.burns;
      if (left > 0) inked(p, (q) => tongue(q.stand(w.at), t, 0.8, { ...f, tall: f.tall * k * Math.min(1, left * 1.7), w: f.w * k * Math.min(1, 0.5 + left) }, C, k), { ink: hex("#4a1420") });
      // its own thread of smoke
      if (left > -0.3) for (let j = 0; j < 3; j++) { const u = (t * 0.9 + j / 3 + f.n) % 1; puff(p.stand([w.at[0] + 5 * u, w.at[1], f.tall + 34 * u]), 0, 0, 3.5 + 5 * u, ASH.slice(1), { a: 0.4 * (1 - u) * Math.min(1, left + 0.3), seed: j + f.n }); }
    }
    for (const s of sparks) {
      const w = thrown(s.at, s.v, t + F * 0.5), u = t / s.life;
      if (u < 1 && !w.down && w.at[1] < 0 === far) splinter(p.stand(w.at), 0, 0, heading(w.v), s.len * (1.1 - 0.6 * u), C[u < 0.5 ? 4 : u < 0.75 ? 3 : 2], C[u < 0.5 ? 2 : 1]);
    }
    for (const e of embers) {
      const w = floating(e);
      if (!w || w.at[1] < 0 !== far || (w.u > 0.6 && (frame() + e.n) % 3 === 0)) continue;
      p.stand(w.at).dot(0, 0, C[w.u < 0.35 ? 4 : w.u < 0.65 ? 3 : 2], w.a);
      p.dot(0, 1, C[w.u < 0.5 ? 2 : 1], w.a * 0.8);
    }
  };
  const floating = (e) => {
    const age = t - e.t0, u = age / e.life;
    return u < 0 || u >= 1 ? null : { u, at: [e.a + Math.sin(age * 2.6 + e.sway) * e.wide * Math.min(1, age) + 7 * age, e.b, e.h + e.up * ease.outQuad(u)], a: Math.min(1, u * 6) * (1 - smooth(0.7, 1, u)) };
  };
  const cracks = Array.from({ length: 14 }, (_, i) => { const g = i * 2.39996, d = 0.14 + 0.3 * rng.next(); return { a: Math.cos(g) * d, b: Math.sin(g) * d, x: rng.range(-0.1, 0.1), y: rng.range(-0.09, 0.09), n: i }; });
  const heatLeft = () => clamp(1 - t / 2.6) ** 1.3;
  return {
    update: (dt) => { t += dt; },
    ground(p) {
      const f = frame(), a = fade();
      if (a <= 0) return;
      // the scorch: a soft edge of soot, the torn middle, and what still glows in it
      veil(p, R * 0.74, E[0], (d) => 0.5 * a * Math.min(1, t * 9) * (1 - smooth(0.45, 1, d)));
      const m = 0.56 * ease.outCubic(clamp((t + F) / 0.2));
      for (const [z, c, s] of [[1, E[1], 1], [0.76, E[0], 2]]) p.floor().poly(burst(15, (i) => R * m * z * (0.68 + 0.32 * rand(i, o.seed, s)), 0.78), c, 0.85 * a);
      const heat = heatLeft();
      if (heat > 0.02 && f > 0) {
        veil(p, R * 0.42, C[1], (d) => 0.65 * heat * (1 - smooth(0.2, 1, d)));
        for (const c of cracks) p.floor().line(c.a * R, c.b * R, (c.a + c.x) * R, (c.b + c.y) * R, C[clamp(Math.floor(heat * 5 - rand(c.n, f >> 1) * 1.4), 0, 4)], Math.min(1, heat * 2.4));
      }
      if (f < 2) inked(p, (q) => {
        q.floor().poly(burst(12, (i) => R * [0.72, 0.86][f] * (0.66 + 0.34 * rand(i, o.seed, 8)), 0.42, 0.1), C[f ? 1 : 2]);
        q.floor().poly(burst(12, (i) => R * [0.56, 0.6][f] * (0.66 + 0.34 * rand(i, o.seed, 8)), 0.46, 0.1), C[f ? 3 : 4]);
      });
      // the shock runs out to where it hurts and stays there a moment
      if (f > 0 && t < 1.1) inked(p, (q) => brokenHoop(q, R * (t < 0.12 ? 0.8 : t < 0.2 ? 0.95 : 1), Math.max(2.4, 12 * k * (1 - t / 0.5)), t < 0.3 ? [C[4], C[3], C[2]] : [C[2], C[1]], { n: 10, seed: 7, lump: 0.4 }), { a: 1 - smooth(0.28, 1.05, t) });
    },
    back(p) {
      rolling(p, true);
      clouds(p);
      if (frame() < 2) inked(p, (q) => flash(q, frame(), false));
      flying(p, true);
    },
    front(p) {
      rolling(p, false);
      if (frame() < 2) inked(p, (q) => flash(q, frame(), true));
      flying(p, false);
    },
    light(p) {
      const f = frame(), hot = Math.exp(-t / 0.26) * (0.9 + 0.1 * rand(f, 5)), heat = heatLeft();
      if (f < 2) shining(p, 0.4, (q) => { this.ground(q); inked(q.stand(), (r) => flash(r, f, false)); });
      else if (t < 0.7) shining(p, 0.5, (q) => clouds(q, 0.72));
      p.floor().glow(0, 0, R * 2.1, C[1], 0.85 * hot);
      p.stand([0, 0, 26 * k]).glow(0, 0, R * 1.5, C[1], 0.7 * hot);
      p.floor().glow(0, 0, R * 0.7, C[1], 0.5 * heat);
      if (f > 0 && t < 1.1) p.floor().glowRing(0, 0, R, 26, C[1], 0.45 * (1 - smooth(0.1, 0.9, t)));
      // every ball of fire shines until it has cooled
      for (const q of puffs) {
        const age = t - q.t0, h = heatOf(q, age);
        if (age >= 0 && h < 0.8 && f > 0) p.stand(atOf(q, age)).glow(0, 0, q.r * 2.1 * k, C[1], 0.12 * (1 - h / 0.8));
      }
      for (const b of fires) {
        const w = thrown(b.at, b.v, t), left = w.down ? clamp(1 - w.since / b.burns) : 1;
        if (left <= 0) continue;
        const flick = 0.85 + 0.15 * rand(f, b.n);
        p.stand([w.at[0], w.at[1], w.at[2] + 8]).glow(0, 0, 26 * k, C[2], 0.5 * Math.min(1, left * 1.6) * flick);
        if (w.down) p.floor(w.at).glow(0, 0, 46 * k, C[1], 0.42 * Math.min(1, left * 1.6) * flick);
      }
      for (const s of sparks) {
        const w = thrown(s.at, s.v, t + F * 0.5);
        if (t < s.life && !w.down) p.stand(w.at).glow(0, 0, 9, C[2], 0.5);
      }
      for (const e of embers) { const w = floating(e); if (w) p.stand(w.at).glow(0, 0, 8, C[w.u < 0.5 ? 2 : 1], 0.55 * w.a); }
    },
  };
}
