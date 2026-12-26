// The spark of a blow that lands, for the hero's own attacks in Wildgrave, in 8 directions: the long ray points the way the
// blow went. The side view's flash, rays and flying sparks. The pivot is on the ground under the hit; height is how far up
// it lands (the game may shift it for bigger or smaller bodies).

import { hex, Rng } from "../../core/index.js";
import { meta as side } from "../../fx/impacts/hit-spark.js";
import { FIRE, burst, heading, inked, splinter, thrown } from "../_lib.js";

const F = 1 / 12;

export const SWING = (t) => (t < 0.08 ? { action: "attack", frame: 1 } : t < 0.16 ? { action: "attack", frame: 2 } : t < 0.33 ? { action: "attack", frame: 3 } : undefined);
export const meta = { ...side, duration: 4 / 12, fps: 12, options: { palette: FIRE, height: 46, size: 1, seed: 3 } };
export const iso = { palette: "fire", size: (o) => [190 * o.size, 180 * o.size + o.height], origin: (o) => [95 * o.size, Math.round(95 * o.size + o.height * 0.87)], dirs: 8, radius: 0, lift: (o) => o.height, show: { t: 1 / 12, at: [80, 0, 0], target: "assassin", pose: SWING } };

export function create(o, view) {
  const C = o.palette.map(hex), rng = new Rng(o.seed), k = o.size, at = [0, 0, o.height], long = 0.6 + 0.4 * view.squash; // shorter toward the viewer and away
  // sparks in a cone round the blow's direction
  const sparks = Array.from({ length: 12 }, (_, i) => {
    const g = rng.range(-0.75, 0.75), sp = rng.range(120, 300) * k, [a, b] = view.at(Math.cos(g) * sp, Math.sin(g) * sp);
    return { v: [a, b, rng.range(-60, 190) * k], len: rng.range(4, 8) * k, last: 1 + (i % 3) };
  });
  // a star with one long ray ahead, a shorter one back, short ones across
  const star = (q, m, turn, c, n = 8) => q.aim(at).poly(burst(n, (i) => {
    const g = (i / n) * Math.PI * 2, ahead = Math.cos(g);
    return m * k * (i === 0 ? 34 * long : ahead < -0.9 ? 18 * long : Math.abs(ahead) < 0.1 ? 17 : 11);
  }, 0.36, turn), c);
  let t = 0;
  return {
    update: (dt) => { t += dt; },
    front(p) {
      const f = Math.round(t / F);
      if (f > 3) return;
      inked(p, (q) => {
        if (f === 0) (star(q, 0.74, 0, C[3]), star(q, 0.58, 0, C[4]));
        if (f === 1) (star(q, 1.12, 0, C[1]), star(q, 0.94, 0, C[2]), star(q, 0.7, 0, C[3]), star(q, 0.42, 0, C[4]));
        if (f === 2) { // the star is gone but for the points of its rays
          q.aim(at);
          for (const [g, r0, r1, w] of [[0, 20 * long, 40 * long, 2.2], [Math.PI, 12 * long, 21 * long, 1.6], [Math.PI / 2, 11, 20, 1.6], [-Math.PI / 2, 11, 20, 1.6], [0.8, 10, 15, 1.2], [-0.8, 10, 15, 1.2]]) {
            const c = Math.cos(g), s = Math.sin(g), m = (r0 + r1) / 2;
            q.poly([[c * r0 * k, s * r0 * k], [(c * m - s * w) * k, (s * m + c * w) * k], [c * r1 * k, s * r1 * k], [(c * m + s * w) * k, (s * m - c * w) * k]], C[g ? 2 : 3]);
          }
        }
        for (const s of sparks) {
          if (f < 1 || f > s.last) continue;
          const w = thrown(at, s.v, t, 900);
          splinter(q.stand(w.at), 0, 0, heading(w.v), s.len * (1.25 - 0.25 * f), C[f < 3 ? 4 : 3], C[f < 3 ? 2 : 1]);
        }
      });
    },
    light(p) {
      const f = Math.round(t / F);
      if (f > 3) return;
      p.stand(at).glow(0, 0, 46 * k, C[2], [0.7, 0.62, 0.3, 0.1][f]);
      p.glow(0, 0, 18 * k, C[3], [0.6, 0.4, 0.1, 0][f]);
      if (f < 3) { const [a, b] = view.at((f + 1) * 13 * k * long, 0); p.stand([a, b, o.height]).glow(0, 0, 24 * k, C[2], [0.3, 0.5, 0.4][f]); }
      p.floor().glow(0, 0, 46 * k, C[1], [0.34, 0.3, 0.16, 0.05][f]);
      for (const s of sparks) if (f > 0 && f <= s.last) p.stand(thrown(at, s.v, t, 900).at).glow(0, 0, 8 * k, C[2], 0.5);
    },
  };
}
