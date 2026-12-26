// A blow that was held off, for heroes who take less damage in Wildgrave (a taunt, a shield), in 8 directions: a steel
// shield flares up on the side the blow came from, rings and breaks up, with sparks where it was struck. The side view's
// barrier as a real shield, bent round the body: behind it when the blow comes from beyond.

import { hex, Rng, clamp, rand } from "../../core/index.js";
import { meta as side } from "../../fx/impacts/shield-block.js";
import { FIRE, burst, heading, inked, solid, splinter, thrown } from "../_lib.js";

const F = 1 / 12, ARC = 0.92; // half the angle the shield covers, in radians

export const meta = { ...side, duration: 5 / 12, fps: 12, options: { palette: ["#262d42", "#505e78", "#8e9aab", "#b8c1c7", "#dce0d8"], sparks: FIRE, shine: "#78aee6", away: 34, low: 14, high: 78, seed: 6 } };
export const iso = { palette: "knight", size: (o) => [o.away * 2 + 170, o.high + 190], origin: (o) => [o.away + 85, o.high + 97], dirs: 8, radius: 0, lift: 46, show: { t: 1 / 12 } };

export function create(o, view) {
  const C = o.palette.map(hex), S = o.sparks.map(hex), rng = new Rng(o.seed), R = o.away, tall = o.high - o.low, HIT = o.low + tall * 0.62;
  // the shield's outline over its width u -1..1: a level top, a pointed foot
  const top = (u) => o.high - 11 * u * u * u * u, foot = (u) => o.low + tall * 0.62 * Math.pow(Math.abs(u), 1.8);
  const at = (u, h, r = R) => view.about(Math.cos(u * ARC) * r, Math.sin(u * ARC) * r * 1.02, h);
  const COLS = 24, ROWS = 16, EDGE = 1;
  const tile = (i, j) => { const u0 = (i / COLS) * 2 - 1, u1 = ((i + 1) / COLS) * 2 - 1, h = (u, v) => foot(u) + (top(u) - foot(u)) * v; return { u0, u1, um: (u0 + u1) / 2, v: (j + 0.5) / ROWS, h: (u, dv) => h(u, (j + dv) / ROWS) }; };
  const sparks = Array.from({ length: 16 }, (_, i) => { const g = rng.range(-1.5, 1.5), sp = rng.range(70, 260), [a, b] = view.at(Math.cos(g) * sp, Math.sin(g) * sp); return { v: [a, b, rng.range(-20, 280)], len: rng.range(4, 9), last: 1 + (i % 4) }; });
  let t = 0;
  // how a piece of the plate catches the light, which comes from the upper left
  const lit = (u, v) => { const [nx, ny] = view.at(Math.cos(u * ARC), Math.sin(u * ARC)); return clamp(0.5 - 0.42 * nx - 0.1 * ny + 0.32 * (v - 0.5), 0, 0.999); };
  const layer = (p, far) => {
    const f = Math.round(t / F);
    if (f > 4) return;
    const wave = [0, 0.5, 1.05, 1.6][Math.min(3, f)]; // the ring running out from where it was struck
    if (f < 4) inked(p, (q) => {
      for (let i = 0; i < COLS; i++)
        for (let j = 0; j < ROWS; j++) {
          const s = tile(i, j), off = Math.hypot(s.um * 0.95, (s.v - 0.62) * 1.25), edge = i < EDGE || i >= COLS - EDGE || j >= ROWS - EDGE || j < EDGE, I = Math.floor(i / 3), J = Math.floor(j / 3); // it breaks in plates of 3 x 3
          if (at(s.um, 0)[1] < 0 !== far) continue;
          // it breaks from the point of impact outward; the pieces are pushed out
          if (f === 2 && off < 0.55 && rand(I, J, o.seed) < 0.8) continue;
          if (f === 2 && !edge && rand(I, J, 4) < 0.25) continue;
          if (f === 3 && (off < 0.6 || rand(I, J, 7) < 0.6)) continue;
          const r = R + (f === 0 ? 3 : 0) + [0, 0, 3, 8][f] * (0.6 + 0.8 * rand(I, J, 2));
          const ring = Math.abs(off - wave) < 0.13, L = lit(s.um, s.v);
          const c = f === 0 ? C[edge ? 3 : 4] : edge ? C[f === 3 ? 2 : 4] : ring ? C[4] : C[L < 0.36 ? 1 : L < 0.72 ? 2 : 3];
          solid(q, [at(s.u0, s.h(s.u0, 0), r), at(s.u1, s.h(s.u1, 0), r), at(s.u1, s.h(s.u1, 1), r), at(s.u0, s.h(s.u0, 1), r)], c);
        }
      // a ridge down the middle
      if (f === 1 && at(0, 0)[1] < 0 === far) { for (let h = foot(0) + 4; h < top(0) - 4; h++) { const [a, b] = at(0, 0, R + 1); q.stand([a, b, h]).px(0, 0, C[4]); q.px(1, 0, C[1]); } }
    }, { all: true });
    // where it was struck
    const spot = at(0, HIT, R + 3);
    if (spot[1] < -1 !== far) return;
    inked(p, (q) => {
      if (f < 3) for (const [m, c] of f === 0 ? [[0.8, S[3]], [0.55, S[4]]] : f === 1 ? [[1.1, S[1]], [0.86, S[2]], [0.6, S[3]], [0.34, S[4]]] : [[0.6, S[1]], [0.4, S[2]]]) q.stand(spot).poly(burst(9, (i) => m * (12 + 8 * rand(i, o.seed, 3)), 0.4, 0.2), c);
      for (const s of sparks) {
        if (f < 1 || f > s.last) continue;
        const w = thrown(spot, s.v, t - F * 0.4, 1000);
        if (!w.down) splinter(q.stand(w.at), 0, 0, heading(w.v), s.len * (1.25 - 0.2 * f), S[f < 3 ? 4 : 3], S[f < 3 ? 2 : 1]);
      }
    });
  };
  return {
    update: (dt) => { t += dt; },
    back: (p) => layer(p, true),
    front: (p) => layer(p, false),
    light(p) {
      const f = Math.round(t / F), spot = at(0, HIT, R + 3), steel = hex(o.shine);
      if (f > 4) return;
      // the plate gives off a cold light, the place where it was struck a warm one
      for (const u of [-0.7, 0, 0.7]) p.stand(at(u, o.low + tall * 0.5)).glow(0, 0, 34, steel, [0.5, 0.34, 0.2, 0.09, 0][f]);
      p.stand(spot).glow(0, 0, 52, S[1], [0.6, 0.5, 0.28, 0.12, 0.04][f]);
      p.glow(0, 0, 18, S[3], [0.4, 0.14, 0.06, 0, 0][f]);
      for (const s of sparks) {
        const w = thrown(spot, s.v, t - F * 0.4, 1000);
        if (f > 0 && f <= s.last && !w.down) p.stand(w.at).glow(0, 0, 8, S[2], 0.5);
      }
    },
  };
}
