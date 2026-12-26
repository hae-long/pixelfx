// A body on fire, for anyone burning in Wildgrave. The side view's small flames, sparks and thin smoke, standing round the
// feet and licking up behind the shoulders; in front they stay below the knees. The white and orange flash of the body is
// not here: the game tints the body itself. width and height are the body's, in pixels. Hordes burn, so it stays opaque and short.

import { deep, hex, project, Rng, rand, TAU } from "../../core/index.js";
import { meta as side } from "../../fx/status/burning.js";
import { FIRE, cloud, inked, offBody, shining, tongue } from "../_lib.js";

const N = 8, F = 1 / 12, D = N * F;

export const meta = { ...side, duration: D, fps: 12, options: { palette: FIRE, smoke: ["#262d42", "#4a474c", "#736e70"], rim: "#4a1420", width: 44, height: 80, seed: 3 } };
export const iso = { palette: "fire", size: (o) => [o.width * 2 + 52, o.height + 100], origin: (o) => [o.width + 26, o.height + 60], dirs: 1, radius: 0.35, show: { lamp: [-130, 40] } };

export function create(o) {
  const C = o.palette.map(hex), W = o.width, H = o.height, k = W / 44, rng = new Rng(o.seed);
  // where it burns: round the feet, and behind the body up its sides. [a, b, h (of the foot of the flame), height, half width]
  const spots = [];
  for (const [g, h, w] of [[-90, 34, 8], [-138, 32, 7], [-42, 35, 7], [-170, 27, 6.5], [-10, 25, 6.5], [22, 17, 5.5], [58, 12, 5], [90, 8, 4], [124, 13, 5], [158, 19, 6]])
    spots.push({ a: Math.cos((g / 360) * TAU) * W * 0.5, b: deep(Math.sin((g / 360) * TAU) * W * 0.46), h: 0, tall: h * k, w: w * k });
  for (const [x, y, h, w] of [[-0.5, 0.3, 24, 6], [0.52, 0.26, 25, 6], [-0.44, 0.58, 24, 5.5], [0.46, 0.56, 22, 5.5], [-0.12, 0.86, 22, 6], [0.14, 0.9, 26, 5.5]]) spots.push({ a: x * W, b: -1, h: y * H, tall: h * k, w: w * k });
  // each is a big tongue with a smaller one at its side
  for (const s of [...spots]) spots.push({ ...s, a: s.a + rng.sign() * s.w * 0.85, b: s.b + (s.b < 0 ? -0.5 : 0.5), tall: s.tall * rng.range(0.5, 0.68), w: s.w * 0.72 });
  spots.forEach((s, i) => { s.n = i * 11 + o.seed; s.lean = rng.range(-2.5, 1); });
  spots.sort((p, q) => p.b - q.b);
  const sparks = Array.from({ length: 16 }, (_, i) => ({ a: rng.range(-0.55, 0.55) * W, b: i % 3 ? -2 : 6, h: rng.range(0.05, 0.7) * H, born: rng.int(0, N - 1), life: rng.int(4, 7), up: rng.range(26, 52), sway: rng.range(-10, 4), ph: rng.range(0, TAU) }));
  const fumes = Array.from({ length: 4 }, (_, i) => ({ a: [-0.26, 0.2, -0.06, 0.3][i] * W, born: [0, 3, 5, 6][i], life: 5 + (i % 2), r: rng.range(5, 7.5), seed: i }));
  let t = 0;
  const frame = () => Math.round(t / F) % N;

  const flame = (p, s) => {
    const [h, sway] = tongue(p.stand([s.a, s.b, s.h]), t, D, s, C, k);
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
    inked(p, (q) => { for (const s of spots) if (s.b < 0 === far) flame(q, s); }, { ink: hex(o.rim) });
    for (const s of sparks) {
      const age = (f - s.born + N) % N, u = age / s.life;
      if (u > 1 || s.b < 0 !== far) continue;
      p.stand([s.a + s.sway * u + Math.sin(age * 1.1 + s.ph) * 2, s.b, s.h * (far ? 1 : 0.35) + s.up * u * (far ? 1 : 0.5)]);
      p.px(0, 0, u < 0.4 ? C[4] : u < 0.75 ? C[3] : C[1]);
      if (u < 0.5) p.px(0, 1, C[2]);
    }
  };
  return {
    update: (dt) => { t += dt; },
    back: (p) => layer(p, true),
    front: (p) => layer(p, false),
    light(p) {
      shining(p, 0.4, (q) => { for (const s of spots) if (s.b < 0) flame(q, s); }, (x, y) => offBody(x, y, W, H));
      warmth(p, spots, C, H, k, 0.82 + 0.18 * rand(frame(), 4));
      for (const s of sparks) {
        const age = (frame() - s.born + N) % N, u = age / s.life, far = s.b < 0;
        if (u <= 1) spark(p, [s.a + s.sway * u + Math.sin(age * 1.1 + s.ph) * 2, s.b, s.h * (far ? 1 : 0.35) + s.up * u * (far ? 1 : 0.5)], 7, C[2], 0.5 * (1 - u), W, H);
      }
    },
  };
}

/** The light of a spark, hidden by the body if it flies behind it. */
const spark = (p, at, r, c, k, W, H) => p.stand(at).glow(0, 0, r, c, at[1] < 0 ? k * offBody(...project(...at), W, H) : k);
/** The light of the flames: on the ground, on the body, and round each of them. */
function warmth(p, spots, C, H, k, flick) {
  p.floor().glow(0, 0, 66 * k, C[1], 0.5 * flick);
  p.stand([0, 0, H * 0.5]).glow(0, 0, 84 * k, C[1], 0.3 * flick);
  for (const s of spots) if (s.tall > 16 * k) p.stand([s.a, s.b, s.h + s.tall * 0.4]).glow(0, 0, s.tall * 0.95, C[1], 0.15 * flick);
}
