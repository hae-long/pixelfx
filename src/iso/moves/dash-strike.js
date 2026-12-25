// The knight's shield charge in Wildgrave, in 8 directions: a wedge of blue-white air before the shield, lines of speed
// past the body and dust off the feet. The side view's burst line, afterimages and dust without its blade. It is drawn
// round the body and moves with it; run is how long the charge lasts, after which the wedge flies on and breaks up and the
// dust it raised thins out.

import { cells, hex, project, Rng, clamp, rand, smooth, TAU } from "../../core/index.js";
import { meta as side } from "../../fx/moves/dash-strike.js";
import { DUST, inked, offBody, puff, solid } from "../_lib.js";

const F = 1 / 12, RUN = 0.25, END = 0.85;

export const meta = { ...side, duration: END, fps: 12, options: { palette: ["#254b85", "#3d76b8", "#78aee6", "#dce0d8"], dust: DUST, seed: 2 } };
export const iso = { size: [330, 280], origin: [165, 180], dirs: 8, radius: 0, soft: true, tail: 6 * F, show: { t: 2 / 12, run: (t) => cells(6) * Math.min(1, t / RUN) } };

export function create(o, view) {
  const C = o.palette.map(hex), rng = new Rng(o.seed);
  // the wedge: a cone of air with its point ahead of the shield. Behind the point it splits into blades that thin out as
  // they sweep back past the body. v 0..1 runs from the point to their ends, g goes round the way the body runs
  const BLADES = 7, NOSE = 68, V = 24, G = 63, hand = view.forward[0] > 0 ? -1 : 1; // hand: which way they curl, so that none crosses the face
  const cone = (v, g, out, wide) => { const r = 46 * wide * Math.sqrt(v); return view.at(NOSE + out - 76 * v, Math.cos(g) * r * 0.86 * hand, Math.max(2, 44 + Math.sin(g) * r)); };
  const lines = Array.from({ length: 18 }, (_, i) => ({ y: ((i * 0.618) % 1) * 84 - 42, h: rng.range(4, 84), x: rng.range(-44, -14), len: rng.range(34, 82), thick: i % 3 === 0, n: i }));
  const puffs = Array.from({ length: 15 }, (_, i) => ({ x: -6 - 6.8 * i, y: ((i % 3) - 1) * 11 + rng.range(-3, 3), r: rng.range(9.5, 13.5) - 0.3 * i, t0: F * Math.floor(i / 5), life: rng.range(0.46, 0.68), n: i }));
  let t = 0;
  const layer = (p, far) => {
    const f = Math.round(t / F);
    const isFar = (at) => at[1] < 0 === far;
    // dust off the feet; it stays behind when the body stops
    for (const s of puffs) {
      const u = (t - s.t0) / s.life, at = view.at(s.x - 14 * u, s.y * (1 + 0.6 * u), 4 + 7 * u);
      if (u >= 0 && u < 1 && isFar(at)) puff(p.stand(at), 0, 0, s.r * (0.75 + 0.6 * u), o.dust, { a: 0.74 * smooth(-0.1, 0.1, u) * (1 - smooth(0.25, 1, u)), seed: s.n + u * 0.4, flat: 0.66 });
    }
    // lines of speed along the way it went
    if (f < 5) for (const s of lines) {
      const len = s.len * [0.5, 1, 1, 0.7, 0.35][f], x1 = s.x - (f > 2 ? 20 * (f - 2) : 0) - 14 * rand(s.n, f), a = view.at(x1, s.y, s.h), b = view.at(x1 - len, s.y, s.h);
      if (!isFar(a) || (f > 2 && s.n % (6 - f) === 0)) continue;
      p.stand();
      const [ax, ay] = [a[0], a[1] * 0.5 - a[2] * 0.866], [bx, by] = [b[0], b[1] * 0.5 - b[2] * 0.866];
      p.line(ax, ay, bx, by, (v) => (v < 0.35 ? C[f < 4 ? 3 : 2] : v < 0.7 ? C[2] : C[1]));
      if (s.thick) p.line(ax + (ax - bx) * -0.12, ay + 1 + (ay - by) * -0.12, ax + (bx - ax) * 0.6, ay + 1 + (by - ay) * 0.6, C[1]);
    }
    // the wedge
    if (f > 5) return;
    const out = [-14, 0, 3, 14, 28, 42][f], wide = [0.72, 1, 1, 1.1, 1.22, 1.34][f], from = [0, 0, 0, 0.12, 0.3, 0.45][f], torn = [0, 0, 0, 0.25, 0.6, 0.86][f], thin = [1, 1, 1, 0.72, 0.5, 0.36][f];
    inked(p, (q) => {
      for (let i = 0; i < V; i++) {
        const v0 = i / V, v1 = (i + 1) / V, vm = (v0 + v1) / 2, half = Math.pow(Math.max(0, 1 - vm / 0.98), 0.9) * thin * (far ? 1 : 1 - 0.45 * vm); // before the body the blades are thinner
        for (let j = 0; j < G; j++) {
          const u = ((j + 0.5) / G) * BLADES, k = Math.floor(u), z = (u - k) * 2 - 1; // the blade, and the place across it
          if (Math.abs(z) > half || (from && vm < from + 0.3 * Math.abs(z) + 0.12 * rand(k, 5)) || (torn && rand(k, Math.floor(vm * 6), f) < torn)) continue;
          const turn = 0.7 * vm + 0.16 * f, g0 = (j / G) * TAU + turn, g1 = ((j + 1) / G) * TAU + turn;
          if (!isFar(cone(vm, (g0 + g1) / 2, out, wide))) continue;
          const across = z / Math.max(0.05, half), c = vm < 0.1 ? C[3] : across > 0.45 ? C[1] : across > -0.35 ? C[2] : C[3];
          solid(q, [cone(v0, g0, out, wide), cone(v0, g1, out, wide), cone(v1, g1, out, wide), cone(v1, g0, out, wide)], f === 5 ? C[1] : c);
        }
      }
    }, { ink: C[0] });
  };
  return {
    update: (dt) => { t += dt; },
    back: (p) => layer(p, true),
    front: (p) => layer(p, false),
    // the air before the shield gleams, brightest at its point; round glows only, for the game to draw itself
    light(p) {
      const f = Math.round(t / F), k = [0.75, 1, 0.9, 0.55, 0.3, 0.14][f] ?? 0, out = [-14, 0, 3, 14, 28, 42][f];
      if (!k) return;
      const nose = view.at(NOSE + out - 8, 0, 44), seen = nose[1] < 0 ? 0.25 + 0.75 * offBody(...project(...nose)) : 1; // less of it through the body
      p.stand(nose).glow(0, 0, 44, C[2], 0.62 * k * seen);
      p.glow(0, 0, 16, C[3], 0.5 * k * seen * seen);
      for (let i = 0; i < 6; i++) { // round the edge of the cone, where it is widest
        const at = cone(0.5, (i / 6) * TAU + 0.3, out, [0.72, 1, 1, 1.1, 1.22, 1.34][f]);
        p.stand(at).glow(0, 0, 30, C[1], 0.42 * k * (at[1] < 0 ? 0.6 : 1));
      }
      p.floor(view.at(20 + out, 0)).glow(0, 0, 80, C[1], 0.45 * k);
    },
  };
}
