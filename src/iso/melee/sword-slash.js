// A sword swing for Wildgrave's knight, in all 8 directions and never mirrored: the sword is in the right hand, so it
// always comes down from the body's upper right, passes ahead and ends at the lower left. The side view's crescent, its
// ragged tail, the glint and the sparks, on the plane the knight's own blade moves in.

import { cells, hex, Rng, clamp, rand, project } from "../../core/index.js";
import { meta as side } from "../../fx/melee/sword-slash.js";
import { FIRE, inked, splinter, thrown, heading } from "../_lib.js";

export const meta = { ...side, duration: 5 / 12, fps: 12, options: { palette: ["#181d30", "#254b85", "#8e9aab", "#dce0d8"], sparks: FIRE, shine: "#3d76b8", reach: 1.2, seed: 2 } };
const at0 = (o) => Math.ceil(cells(o.reach)) + 50;
export const iso = {
  palette: "knight",
  size: (o) => [2 * at0(o), 2 * at0(o) + 10], origin: (o) => [at0(o), at0(o) + 40], dirs: 8, radius: (o) => o.reach,
  // the knight's own swing, from the tick that hits
  show: { t: 1 / 12, pose: (t) => (t < 0.08 ? { action: "attack", frame: 1 } : t < 0.16 ? { action: "attack", frame: 2 } : t < 0.33 ? { action: "attack", frame: 3 } : undefined) },
};

const F = 1 / 12, DEG = Math.PI / 180;
const HAND = 46; // the height the swing turns about
// how steeply the plane of the swing leans. The knight's blade leans about 62 degrees, but drawn so the crescent would be a
// sliver in some directions: it lies flatter where the knight is seen from the front or from behind, and stands steeper
// where the sword hand is the far or the near one, so that every direction shows the whole of it
const LEAN = { down: 35, down_right: 112, right: 88, up_right: 98, up: 35, up_left: 60, left: 70, down_left: 60 };

export function create(o, view) {
  const C = o.palette.map(hex), S = o.sparks.map(hex), rng = new Rng(o.seed), lean = (LEAN[view.name] ?? 45) * DEG;
  const c0 = view.at(4, 3, HAND), R = cells(o.reach) - 4, W = R * 0.3;
  // the plane: u ahead, v to the body's left and down; angles run the way the blade does
  const u = view.forward, v = [-view.right[0] * Math.cos(lean), -view.right[1] * Math.cos(lean), -Math.sin(lean)];
  const a0 = -112 * DEG, a1 = Math.min((view.name === "up" ? 46 : 74) * DEG, Math.asin(clamp((HAND - 5) / (R * Math.sin(lean)), 0, 1))), span = a1 - a0;
  const at = (r, g) => { const x = Math.cos(g) * r, y = Math.sin(g) * r; return [c0[0] + u[0] * x + v[0] * y, c0[1] + u[1] * x + v[1] * y, c0[2] + v[2] * y]; };
  const along = (r, g) => { const [x0, y0] = project(...at(r, g - 0.02)), [x1, y1] = project(...at(r, g + 0.02)); return Math.atan2(y1 - y0, x1 - x0); };
  // [tail, head, thickness, how ragged the tail is, how much is torn away] of each frame, as shares of the whole swing
  const KEYS = [[0, 0.72, 1, 0.45, 0], [0.12, 1, 1, 0.6, 0], [0.42, 1, 0.74, 0.8, 0.3], [0.66, 1, 0.42, 1, 0.62]];
  const sparks = Array.from({ length: 11 }, (_, i) => {
    const g = a1 - rng.range(0, 0.35), p = at(R - 4, g), q = at(R - 4, g + 0.05), l = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), sp = rng.range(110, 330);
    return { at: p, v: q.map((k, j) => ((k - p[j]) / l) * sp + rng.range(-60, 60) + (j === 2 ? 70 : 0)), len: rng.range(4, 9), last: 2 + (i % 3) };
  });
  const chips = Array.from({ length: 9 }, () => ({ g: a0 + span * rng.range(0.3, 0.98), out: rng.range(20, 60), len: rng.range(4, 9) }));
  let t = 0;

  const smear = (p, far) => {
    const f = Math.round(t / F);
    if (f < KEYS.length) {
      const [tail, head, thick, ragged, torn] = KEYS[f], g0 = a0 + span * tail, len = span * (head - tail);
      inked(p, (q) => {
        q.plane(u, v, c0).shade(-R - 2, -R - 2, R + 2, R + 2, (x, y) => {
          const r = Math.hypot(x, y);
          if (r > R || r < R - W * 1.05) return;
          const b = c0[1] + u[1] * x + v[1] * y;
          if (b < 0 !== far) return;
          const k = (Math.atan2(y, x) - g0) / len;
          if (k < 0 || k > 1) return;
          // thickest a little behind the leading edge, a hair at the tail
          const w = W * thick * Math.pow(k, 0.62) * Math.sqrt(clamp((1 - k) / 0.1)), d = R - r;
          if (w < 0.8 || d > w) return;
          const z = d / w, lane = Math.floor(d / 2.6), cut = rand(lane, o.seed, f, 1);
          if (lane > 0 && k < ragged * 0.72 * cut) return; // the tail frays into streaks
          if (torn && lane > 0 && rand(lane, f, 2) < torn && Math.abs(k - 0.25 - 0.6 * rand(lane, f, 3)) < torn * 0.34) return;
          if (lane > 1 && rand(lane, o.seed, 5) < 0.3 && k > 0.2 + 0.4 * cut && k < 0.55 + 0.4 * cut) return C[0]; // dark lines of speed
          return z < 0.3 ? C[3] : z < 0.62 ? C[f < 2 ? 2 : 1] : C[1];
        });
      }, { ink: C[0] });
    }
    // slivers of the edge left hanging where it passed
    if (f >= 2 && f < 5) inked(p, (q) => {
      for (const s of chips) {
        const r = R + s.out * 0.1 * (f - 1), pt = at(r, s.g + 0.05 * (f - 2));
        if (pt[1] < 0 !== far || (f === 4 && s.len < 7)) continue;
        splinter(q.stand(pt), 0, 0, along(R, s.g), s.len * [1.5, 1.1, 0.7][f - 2], C[f === 4 ? 2 : 3], C[1]);
      }
    });
    if (f >= 1 && f < 5) inked(p, (q) => {
      for (const s of sparks) {
        const w = thrown(s.at, s.v, t - F * 0.75, 900);
        if (f > s.last || w.at[1] < 0 !== far || w.down) continue;
        splinter(q.stand(w.at), 0, 0, heading(w.v), s.len * (1.2 - 0.22 * f), S[f < 3 ? 4 : 3], S[f < 3 ? 2 : 1]);
      }
      // the glint where the blade stops
      const e = at(R - W * 0.25, a1 - 0.04);
      if (f < 3 && e[1] < 0 === far) {
        const L = f === 1 ? 9 : 4;
        q.stand(e);
        q.poly([[-L, 0], [0, -1.6], [L, 0], [0, 1.6]], C[3]);
        q.poly([[0, -L], [1.6, 0], [0, L], [-1.6, 0]], C[3]);
      }
    });
  };
  return {
    update: (dt) => { t += dt; },
    back: (p) => smear(p, true),
    front: (p) => smear(p, false),
    light(p) {
      const f = Math.round(t / F), cold = hex(o.shine);
      if (f > 4) return;
      // cold light along the edge, strongest where the blade is; warm where it stops
      if (f < KEYS.length) for (let i = 0, [tail, head] = KEYS[f]; i < 8; i++) {
        const u = (i + 0.5) / 8;
        p.stand(at(R - W * 0.3, a0 + span * (tail + (head - tail) * u))).glow(0, 0, 20 + 12 * u, cold, [0.62, 0.55, 0.32, 0.16][f] * (0.35 + 0.65 * u));
      }
      const e = at(R - W * 0.25, a1 - 0.04);
      if (f > 0) p.stand(e).glow(0, 0, 26, S[2], [0, 0.6, 0.36, 0.16, 0.06][f]);
      if (f > 0) for (const s of sparks) {
        const w = thrown(s.at, s.v, t - F * 0.75, 900);
        if (f <= s.last && !w.down) p.stand(w.at).glow(0, 0, 8, S[2], 0.5);
      }
    },
  };
}
