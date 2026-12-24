// A body on fire, for anyone burning in Wildgrave. The side view's small flames, sparks and thin smoke, standing round the
// feet and licking up behind the shoulders; in front they stay below the knees. The white and orange flash of the body is
// not here: the game tints the body itself. width and height are the body's, in pixels.

import { hex, Rng, TAU } from "../../core/index.js";
import { meta as side } from "../../fx/status/burning.js";
import { tnoise } from "../../fx/status/_lib.js";
import { FIRE, cloud, inked } from "../_lib.js";

const N = 8, F = 1 / 12, D = N * F;

export const meta = { ...side, duration: D, fps: 12, options: { palette: FIRE, smoke: ["#262d42", "#4a474c", "#736e70"], width: 44, height: 80, seed: 3 } };
export const iso = { size: (o) => [o.width * 2 + 52, o.height + 100], origin: (o) => [o.width + 26, o.height + 60], dirs: 1, radius: 0.35 };

export function create(o) {
  const C = o.palette.map(hex), W = o.width, H = o.height, k = W / 44, rng = new Rng(o.seed);
  // where it burns: round the feet, and behind the body up its sides. [a, b, h (of the foot of the flame), height, half width]
  const spots = [];
  for (const [g, h, w] of [[-90, 34, 8], [-138, 32, 7], [-42, 35, 7], [-170, 27, 6.5], [-10, 25, 6.5], [22, 17, 5.5], [58, 12, 5], [90, 8, 4], [124, 13, 5], [158, 19, 6]])
    spots.push({ a: Math.cos((g / 360) * TAU) * W * 0.5, b: Math.sin((g / 360) * TAU) * W * 0.46, h: 0, tall: h * k, w: w * k });
  for (const [x, y, h, w] of [[-0.5, 0.3, 24, 6], [0.52, 0.26, 25, 6], [-0.44, 0.58, 24, 5.5], [0.46, 0.56, 22, 5.5], [-0.12, 0.86, 22, 6], [0.14, 0.9, 26, 5.5]]) spots.push({ a: x * W, b: -1, h: y * H, tall: h * k, w: w * k });
  // each is a big tongue with a smaller one at its side
  for (const s of [...spots]) spots.push({ ...s, a: s.a + rng.sign() * s.w * 0.85, b: s.b + (s.b < 0 ? -0.5 : 0.5), tall: s.tall * rng.range(0.5, 0.68), w: s.w * 0.72 });
  spots.forEach((s, i) => { s.n = i * 11 + o.seed; s.lean = rng.range(-2.5, 1); });
  spots.sort((p, q) => p.b - q.b);
  const sparks = Array.from({ length: 16 }, (_, i) => ({ a: rng.range(-0.55, 0.55) * W, b: i % 3 ? -2 : 6, h: rng.range(0.05, 0.7) * H, born: rng.int(0, N - 1), life: rng.int(4, 7), up: rng.range(26, 52), sway: rng.range(-10, 4), ph: rng.range(0, TAU) }));
  const fumes = Array.from({ length: 4 }, (_, i) => ({ a: [-0.26, 0.2, -0.06, 0.3][i] * W, born: [0, 3, 5, 6][i], life: 5 + (i % 2), r: rng.range(5, 7.5), seed: i }));
  let t = 0;
  const frame = () => Math.round(t / F) % N;

  // one flame: rows of pixels in four nested layers, its tip pulled to a point and swaying
  const flame = (p, s) => {
    const swell = 1 + 0.22 * Math.max(0, Math.cos((t / D) * TAU + s.n)), h = s.tall * swell * (0.9 + 0.22 * tnoise(t, D, 6, s.n)), sway = s.lean + tnoise(t, D, 5, s.n + 3) * 3.4 * k;
    p.stand([s.a, s.b, s.h]);
    for (const [lw, lh, c, lift] of [[1, 1, C[0], 0], [0.84, 0.84, C[1], 0], [0.62, 0.66, C[2], 1], [0.4, 0.44, C[3], 2], [0.2, 0.24, C[4], 2]]) {
      const top = h * lh;
      for (let r = lift; r <= top; r++) {
        const u = r / Math.max(1, top), belly = Math.min(1, 0.7 + r / (s.w * 2)), half = s.w * lw * belly * Math.pow(1 - u, 1.05) + tnoise(t, D, 9, s.n + 7, r * 0.3) * 0.7 * (1 - u);
        if (half < 0.35) continue;
        const x = sway * u * u * lh + tnoise(t, D, 6, s.n + 5, r * 0.14) * u * 2.2 * k;
        for (let q = Math.round(x - half); q <= Math.round(x + half); q++) p.px(q, -r, c);
      }
    }
    // a scrap torn off the tip now and then
    const f = (frame() + s.n) % N;
    if (s.tall > 14 * k && f < 3) for (let j = 0; j < 4 - f; j++) p.px(Math.round(sway) - (j > 1 ? 1 : 0), Math.round(-h - 3 - f * 3 - (j % 2)), j ? C[1] : C[2]);
  };
  const layer = (p, far) => {
    const f = frame();
    if (far) for (const s of fumes) {
      const u = ((f - s.born + N) % N) / s.life;
      if (u < 1) cloud(p.stand([s.a - 9 * u, -4, H * 1.02 + 34 * u]), 0, 0, s.r * (0.7 + 0.6 * u) * k, o.smoke, { seed: s.seed, thin: Math.max(0, u * 1.3 - 0.45), wide: 0.55 });
    }
    inked(p, (q) => { for (const s of spots) if (s.b < 0 === far) flame(q, s); }, { ink: hex("#4a1420") });
    for (const s of sparks) {
      const age = (f - s.born + N) % N, u = age / s.life;
      if (u > 1 || s.b < 0 !== far) continue;
      p.stand([s.a + s.sway * u + Math.sin(age * 1.1 + s.ph) * 2, s.b, s.h * (far ? 1 : 0.35) + s.up * u * (far ? 1 : 0.5)]);
      p.px(0, 0, u < 0.4 ? C[4] : u < 0.75 ? C[3] : C[1]);
      if (u < 0.5) p.px(0, 1, C[2]);
    }
  };
  return { update: (dt) => { t += dt; }, back: (p) => layer(p, true), front: (p) => layer(p, false) };
}
