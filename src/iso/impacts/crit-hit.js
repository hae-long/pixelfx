// The impact frame of a heavy blow or an ultimate in Wildgrave, in 8 directions: a white flash first, then a jagged star,
// a ring that snaps into arcs and shards flying on past the target. The side view's critical hit without its number and
// letters, which the game writes itself. The pivot is on the ground under the hit; height is how far up it lands.

import { hex, Rng, rand, TAU } from "../../core/index.js";
import { meta as side } from "../../fx/impacts/crit-hit.js";
import { FIRE, STEEL, burst, heading, inked, splinter, thrown } from "../_lib.js";
import { SWING } from "./hit-spark.js";

const F = 1 / 12;

export const meta = { ...side, duration: 5 / 12, fps: 12, options: { palette: FIRE, shards: STEEL, core: "#dce0d8", height: 46, size: 1, seed: 5 } };
export const iso = { palette: "fire", size: (o) => [320 * o.size, 320 * o.size + o.height], origin: (o) => [160 * o.size, Math.round(165 * o.size + o.height * 0.87)], dirs: 8, radius: 0, lift: (o) => o.height, show: { t: 1 / 12, at: [80, 0, 0], target: "assassin", pose: SWING } };

export function create(o, view) {
  const C = o.palette.map(hex), S = o.shards.map(hex), rng = new Rng(o.seed), k = o.size, at = [0, 0, o.height], long = 0.62 + 0.38 * view.squash;
  const fly = (n, spread, lo, hi) => Array.from({ length: n }, (_, i) => {
    const g = rng.range(-spread, spread), sp = rng.range(lo, hi) * k, [a, b] = view.at(Math.cos(g) * sp, Math.sin(g) * sp);
    return { v: [a, b, rng.range(-60, 260) * k], len: rng.range(5, 11) * k, last: 2 + (i % 3) };
  });
  const sparks = fly(18, 0.9, 150, 420), shards = fly(9, 0.6, 180, 360);
  const n = 14;
  const star = (q, m, c, seed = 1) => q.aim(at).poly(burst(n, (i, g) => {
    const ahead = Math.cos(g);
    return m * k * (i === 0 ? 62 * long : (22 + 15 * rand(i, o.seed, seed)) * (ahead > 0.5 ? 1.1 : 1) * (i % 2 ? 0.72 : 1));
  }, 0.44), c);
  let t = 0;
  return {
    update: (dt) => { t += dt; },
    front(p) {
      const f = Math.round(t / F);
      if (f > 4) return;
      // the ring stands across the blow, leaning with it: an oval on the screen, wider the more it is seen from ahead
      if (f > 0) inked(p, (q) => {
        const r = [0, 31, 41, 47, 50][f] * k, w = [0, 5, 3.6, 2.4, 1.4][f] * k, open = [0, 0.1, 0.4, 0.66, 0.86][f], thin = 0.42 + 0.5 * (1 - view.squash) + 0.1;
        q.aim(at);
        for (let j = 0; j < 7; j++) {
          const g0 = ((j + 0.2 * rand(j, o.seed)) / 7) * TAU, half = (TAU / 14) * (1 - open * (0.7 + 0.5 * rand(j, 3))), pts = [], back = [];
          if (half < 0.05) continue;
          for (let i = 0; i <= 8; i++) {
            const u = (i / 8) * 2 - 1, g = g0 + u * half, th = w * Math.sqrt(1 - u * u);
            pts.push([Math.cos(g) * r * thin + f * 3 * k, Math.sin(g) * r]);
            back.unshift([Math.cos(g) * (r - th) * thin + f * 3 * k, Math.sin(g) * (r - th)]);
          }
          q.poly([...pts, ...back], C[f < 2 ? 4 : f < 3 ? 3 : 2]);
        }
      });
      inked(p, (q) => {
        if (f === 0) (star(q, 0.9, C[4]), star(q, 0.5, hex(o.core)));
        if (f === 1) (star(q, 1.24, C[0]), star(q, 1.12, C[1]), star(q, 0.92, C[2]), star(q, 0.7, C[3]), star(q, 0.46, C[4]));
        if (f === 2 || f === 3) { // the rays let go of the middle and fly on
          q.aim(at);
          for (let i = 0; i < n; i++) {
            const g = (i / n) * TAU, main = i === 0, c = Math.cos(g), s = Math.sin(g), far = f === 2 ? 1 : 1.24;
            if (!main && f === 3 && i % 3 === 0) continue;
            const r1 = (main ? 76 * long : (30 + 18 * rand(i, o.seed, 1)) * (i % 2 ? 0.8 : 1)) * far * k, r0 = r1 - (main ? 40 * long : 17) * (f === 2 ? 1 : 0.5) * k, m = r0 + (r1 - r0) * 0.35, w = (main ? 4 : 2.3) * (f === 2 ? 1 : 0.6) * k;
            q.poly([[c * r0, s * r0], [c * m - s * w, s * m + c * w], [c * r1, s * r1], [c * m + s * w, s * m - c * w]], C[f === 3 ? 1 : main ? 3 : 2]);
            if (f === 2) q.poly([[c * r0, s * r0], [c * m - s * w * 0.45, s * m + c * w * 0.45], [c * r1 * 0.9, s * r1 * 0.9], [c * m + s * w * 0.45, s * m - c * w * 0.45]], C[main ? 4 : 3]);
          }
        }
        for (const [list, A, B] of [[shards, S[4], S[1]], [sparks, C[f < 3 ? 4 : 3], C[f < 3 ? 2 : 1]]])
          for (const s of list) {
            if (f < 1 || f > s.last) continue;
            const w = thrown(at, s.v, t, 900);
            if (!w.down) splinter(q.stand(w.at), 0, 0, heading(w.v), s.len * (1.3 - 0.2 * f), A, B);
          }
      }, { all: f === 0 });
    },
    light(p) {
      const f = Math.round(t / F);
      if (f > 4) return;
      p.stand(at).glow(0, 0, 88 * k, C[2], [0.72, 0.66, 0.4, 0.2, 0.08][f]);
      p.glow(0, 0, 34 * k, C[3], [0.7, 0.5, 0.16, 0, 0][f]);
      if (f < 4) { const [a, b] = view.at([20, 34, 54, 66][f] * k * long, 0); p.stand([a, b, o.height]).glow(0, 0, 40 * k, C[2], [0.3, 0.5, 0.42, 0.2][f]); }
      p.floor().glow(0, 0, 84 * k, C[1], [0.42, 0.4, 0.26, 0.13, 0.05][f]);
      sparks.forEach((s, i) => {
        const w = thrown(at, s.v, t, 900);
        if (f > 0 && f <= s.last && !w.down) p.stand(w.at).glow(0, 0, (i % 3 ? 8 : 12) * k, C[2], 0.5);
      });
    },
  };
}
