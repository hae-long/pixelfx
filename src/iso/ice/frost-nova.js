// A burst of frost round a point, for the moment Wildgrave's wall of ice breaks. The side view's rings of crystals stand
// all round on the ground, low in front; the frost under them grows as one great snowflake.

import { cells, hex, Rng, clamp, ease, rand, TAU } from "../../core/index.js";
import { meta as side } from "../../fx/ice/frost-nova.js";
import { FROST, STEEL, brokenHoop, cloud, gem, heading, inked, isNear, splinter, stage, thrown } from "../_lib.js";

export const meta = { ...side, duration: 7 / 12, fps: 12, options: { palette: FROST, radius: 2, seed: 4 } };
export const iso = { ...stage(80), dirs: 1, radius: (o) => o.radius, show: { t: 0.25 } };

const F = 1 / 12, BREAK = 4.5 * F; // the ice stands until then

export function create(o) {
  const C = o.palette.map(hex), R = cells(o.radius), k = o.radius / 2, rng = new Rng(o.seed);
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
  const mist = Array.from({ length: Math.round(16 * k) }, (_, i) => ({ g: (i / Math.round(16 * k)) * TAU + rng.range(-0.1, 0.1), q: rng.range(0.82, 0.97), r: rng.range(6, 10), t0: F * rng.range(1.5, 2.5) }));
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
      const u = (t - m.t0) / (F * 3.6);
      if (u < 0 || u > 1 || isNear(m.g) === far) continue;
      const d = R * (m.q - 0.1 * u);
      cloud(p.stand([Math.cos(m.g) * d, Math.sin(m.g) * d, 2 + 5 * u]), 0, 0, m.r * (0.75 + 0.5 * u), [STEEL[2], STEEL[3], STEEL[4]], { seed: m.r * 99, thin: clamp((u - 0.25) / 0.75) });
    }
  };

  return {
    update: (dt) => { t += dt; },
    ground(p) {
      const f = Math.round(t / F);
      if (f >= 7) return;
      const r = front(t), melt = clamp((f - 4) / 3);
      if (melt < 1) inked(p, (q) => flake(q, r * 0.97, 9 * k * (1 - melt), f > 5));
      if (f === 0) inked(p, (q) => {
        const pts = Array.from({ length: 24 }, (_, i) => { const g = (i / 24) * TAU, d = R * (i % 2 ? 0.13 : 0.24 + 0.1 * rand(i, 1)); return [Math.cos(g) * d, Math.sin(g) * d]; });
        q.floor().poly(pts, C[3]);
        q.floor().poly(pts.map(([x, y]) => [x * 0.75, y * 0.75]), C[4]);
      });
      if (f < 6) inked(p, (q) => brokenHoop(q, r, [9, 9, 7, 5, 4, 3][f] * Math.sqrt(k), [C[4], C[3], C[2]], { gap: [0, 0, 0.12, 0.35, 0.6, 0.8][f], n: 13, seed: 3 + f, lump: 0.4 }));
    },
    back(p) {
      vapour(p, true);
      crystals(p, true);
      inked(p, (q) => flying(q, true));
    },
    front(p) {
      crystals(p, false);
      vapour(p, false);
      inked(p, (q) => flying(q, false));
    },
  };
}
