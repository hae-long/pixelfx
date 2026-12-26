// A burst of frost round a point, for the moment Wildgrave's wall of ice breaks. The side view's rings of crystals stand
// all round on the ground, low in front; the frost under them grows as one great snowflake. The ice breaks before half a second
// is over; the frost lies there a while longer and melts, with cold mist over it.

import { cells, hex, Rng, clamp, ease, rand, smooth, TAU } from "../../core/index.js";
import { meta as side } from "../../fx/ice/frost-nova.js";
import { FROST, STEEL, brokenHoop, gem, gleam, heading, inked, isNear, puff, shining, splinter, stage, thrown, veil } from "../_lib.js";

const F = 1 / 12, BREAK = 4.5 * F, END = 1.6; // the ice stands until BREAK

export const meta = { ...side, duration: END, fps: 12, options: { palette: FROST, mist: STEEL.slice(2), radius: 2, seed: 4 } };
export const iso = { palette: "frost", ...stage(100, 36), dirs: 1, radius: (o) => o.radius, soft: true, tail: 7 * F, show: { t: 0.25 } };

export function create(o) {
  const C = o.palette.map(hex), MIST = o.mist.map(hex), R = cells(o.radius), k = o.radius / 2, rng = new Rng(o.seed);
  const front = (t) => R * (0.3 + 0.7 * ease.outCubic(clamp(t / (F * 3))));
  // three rings of crystals leaning outward: tall by the centre, small at the rim
  const gems = [];
  for (const [q, n, h, w, f0] of [[0.3, 6, 46, 13, 0.6], [0.58, 10, 30, 10, 1.2], [0.86, 17, 17, 7, 1.8]])
    for (let i = 0; i < Math.round(n * (0.4 + 0.6 * k)); i++) {
      const g = ((i + rng.range(0.15, 0.85)) / Math.round(n * (0.4 + 0.6 * k))) * TAU, d = R * q * rng.range(0.9, 1.1), low = isNear(g) ? 1 - 0.42 * Math.sin(g) : 1;
      const size = rng.range(0.75, 1.2) * low;
      gems.push({ g, a: Math.cos(g) * d, b: Math.sin(g) * d, h: h * size, w: w * rng.range(0.85, 1.15), lean: Math.cos(g) * h * size * 0.32, t0: F * f0, twin: rng.chance(0.55) ? rng.sign() : 0 });
    }
  gems.sort((p, q) => p.b - q.b);
  // splinters: a few as each crystal punches up, more as it shatters
  const bits = gems.flatMap((s) => Array.from({ length: s.h > 24 ? 9 : 5 }, (_, i) => {
    const up = i < 2, g = s.g + rng.range(-1.1, 1.1), sp = rng.range(40, 150) * (up ? 0.8 : 1);
    return { t0: up ? s.t0 : BREAK, at: [s.a, s.b, up ? 2 : s.h * rng.range(0.1, 0.9)], v: [Math.cos(g) * sp, Math.sin(g) * sp, rng.range(60, 230)], len: rng.range(3, 7) * (s.h > 24 ? 1.3 : 1), c: rng.int(0, 2) };
  }));
  const mist = [
    ...Array.from({ length: Math.round(22 * k) }, (_, i) => ({ g: (i / Math.round(22 * k)) * TAU + rng.range(-0.1, 0.1), q: rng.range(0.78, 0.94), r: rng.range(12, 18), t0: F * rng.range(1.2, 2.6), life: rng.range(0.7, 1.15), a: 0.5 })),
    ...Array.from({ length: Math.round(16 * k) }, (_, i) => ({ g: i * 2.39996, q: rng.range(0.15, 0.68), r: rng.range(13, 20), t0: BREAK - F + rng.range(0, 0.1), life: rng.range(0.7, 1.1), a: 0.42 })),
  ].map((m, i) => ({ ...m, n: i, drift: rng.range(-8, 8) }));
  // rime glittering in the air after the ice has gone
  const glitter = Array.from({ length: Math.round(46 * k) }, (_, i) => { const g = i * 2.39996, d = R * Math.sqrt(rng.range(0.02, 0.9)); return { a: Math.cos(g) * d, b: Math.sin(g) * d, h: rng.range(14, 60), fall: rng.range(14, 40), t0: BREAK + rng.range(0, 0.3), life: rng.range(0.45, 0.85), n: i }; });
  let t = 0;

  const flake = (p, L, w, bare) => {
    // six arms with side branches, as pointed blades lying on the ground
    for (let i = 0; i < 6; i++) {
      const g = (i / 6) * TAU + 0.26, blade = (x, y, ang, len, wid) => {
        const c = Math.cos(ang), s = Math.sin(ang), tip = [x + c * len, y + s * len], mid = [x + c * len * 0.3, y + s * len * 0.3];
        p.floor().poly([[x, y], [mid[0] - s * wid, mid[1] + c * wid], tip], C[3]);
        p.floor().poly([[x, y], [mid[0] + s * wid, mid[1] - c * wid], tip], C[2]);
      };
      if (!bare) blade(0, 0, g, L, w);
      for (const [u, len] of [[0.34, 0.34], [0.58, 0.26], [0.78, 0.14]])
        for (const s of [-1, 1]) blade(Math.cos(g) * L * u, Math.sin(g) * L * u, g + s * 0.95, L * len, w * 0.55);
    }
  };
  const crystals = (p, far) => {
    for (const s of gems) {
      if (s.b < 0 !== far || t < s.t0 || t >= BREAK) continue;
      const up = clamp((t - s.t0) / (F * 1.4) + 0.45), h = s.h * (up < 1 ? up : t - s.t0 < F * 2.4 ? 1.06 : 1);
      p.stand([s.a, s.b, 0]);
      const cols = up < 0.7 ? [C[2], C[3], C[4], C[4], C[4]] : C;
      if (s.twin) (p.stand([s.a + s.twin * s.w * 0.62, s.b - 1, 0]), gem(p, h * 0.55, s.w * 0.7, s.lean * 0.5 + s.twin * h * 0.16, cols));
      gem(p.stand([s.a, s.b, 0]), h, s.w, s.lean, cols);
    }
  };
  const flying = (p, far) => {
    if (t > F * 6.5) return;
    for (const s of bits) {
      const age = t - s.t0;
      if (age < 0) continue;
      const q = thrown(s.at, s.v, age + F * 0.4);
      if (q.at[1] < 0 !== far || (q.down && q.since > F * 0.6)) continue;
      splinter(p.stand(q.at), 0, 0, q.down ? 0 : heading(q.v), s.len * (1 - 0.3 * clamp(age / (F * 3))), C[s.c === 0 ? 3 : 4], C[1]);
    }
  };
  const vapour = (p, far) => {
    for (const m of mist) {
      const u = (t - m.t0) / m.life;
      if (u < 0 || u >= 1 || isNear(m.g) === far) continue;
      const d = R * (m.q - 0.06 * u);
      puff(p.stand([Math.cos(m.g) * d + m.drift * u, Math.sin(m.g) * d, 4 + 8 * u]), 0, 0, m.r * (0.75 + 0.55 * u) * Math.sqrt(k), MIST, { a: m.a * smooth(0, 0.14, u) * (1 - smooth(0.3, 1, u)), seed: m.n + u * 0.4, flat: 0.5 });
    }
  };
  const glint = (g) => {
    const u = (t - g.t0) / g.life, on = rand(g.n, Math.round(t / F)) > 0.35;
    return u < 0 || u >= 1 || !on ? null : { at: [g.a, g.b, g.h - g.fall * u], a: 1 - smooth(0.6, 1, u) };
  };
  const rime = (p, far) => {
    for (const g of glitter) {
      const w = glint(g);
      if (!w || g.b < 0 !== far) continue;
      p.stand(w.at).dot(0, 0, C[4], w.a);
      if (g.n % 4 === 0) for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) p.dot(x, y, C[3], w.a * 0.8);
    }
  };
  const melt = () => 1 - smooth(0.75, END - 0.1, t);
  const wave = (q) => brokenHoop(q, front(t), Math.max(2.2, 10 - 13 * t) * Math.sqrt(k), [C[4], C[3], C[2]], { gap: 0.8 * smooth(0.12, 0.6, t), n: 13, seed: 3, lump: 0.4 });

  return {
    update: (dt) => { t += dt; },
    ground(p) {
      const f = Math.round(t / F), r = front(t), m = melt();
      if (m <= 0) return;
      // the ground white with frost, its edge eaten in as it melts
      veil(p, r, C[2], (d, g) => 0.44 * m * smooth(0, 0.35, d) * (1 - smooth(0.82, 1, d + 0.12 * Math.sin(g * 7) * Math.sin(g * 3 + 1))));
      veil(p, r * 0.98, C[3], (d, g) => 0.36 * m * smooth(0.5, 0.95, d) * (1 - smooth(0.93, 1, d)) * (0.6 + 0.4 * Math.sin(g * 11 + 2)));
      inked(p, (q) => flake(q, r * 0.97, 9 * k * (0.45 + 0.55 * m), false), { a: m });
      if (f === 0) inked(p, (q) => {
        const pts = Array.from({ length: 24 }, (_, i) => { const g = (i / 24) * TAU, d = R * (i % 2 ? 0.13 : 0.24 + 0.1 * rand(i, 1)); return [Math.cos(g) * d, Math.sin(g) * d]; });
        q.floor().poly(pts, C[3]);
        q.floor().poly(pts.map(([x, y]) => [x * 0.75, y * 0.75]), C[4]);
      });
      if (t < 0.65) inked(p, wave, { a: 1 - smooth(0.25, 0.63, t) });
      if (t > 0.25) p.hoop(R, C[3], 0.7 * m * smooth(0.25, 0.6, t));
    },
    back(p) {
      vapour(p, true);
      crystals(p, true);
      inked(p, (q) => flying(q, true));
      rime(p, true);
    },
    front(p) {
      crystals(p, false);
      vapour(p, false);
      inked(p, (q) => flying(q, false));
      rime(p, false);
    },
    light(p) {
      const m = melt(), burst = Math.exp(-t / 0.2), crack = t >= BREAK ? Math.exp(-(t - BREAK) / 0.12) : 0, r = front(t);
      shining(p, 0.3, (q) => { q.fade = m; flake(q, r * 0.97, 9 * k * (0.45 + 0.55 * m), false); if (t < 0.5) wave(q); crystals(q, true); });
      gleam(p, r * 1.12, C[2], (d) => m * (0.2 + 0.32 * burst) * (1 - smooth(0.7, 1, d)));
      p.floor().glowRing(0, 0, r, 34, C[2], 0.12 * m + 0.5 * (1 - smooth(0.05, 0.5, t)));
      p.stand([0, 0, 20]).glow(0, 0, R * 1.05, C[2], 0.42 * burst + 0.4 * crack);
      if (t < BREAK) for (const s of gems) if (t >= s.t0) p.stand([s.a, s.b, s.h * 0.55]).glow(0, 0, 6 + s.h * 0.5, C[3], 0.24);
      for (const g of glitter) { const w = glint(g); if (w) p.stand(w.at).glow(0, 0, g.n % 4 ? 5 : 8, C[3], 0.5 * w.a); }
    },
  };
}
