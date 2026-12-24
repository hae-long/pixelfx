// Steam rising off a raging body, for Wildgrave's berserker. The side view's aura and rising steam, round the feet and up
// behind the shoulders; before the body it stays low. The colour is still open: red means danger from the enemy in the
// game, so nothing here is fixed but the shape. thick 0..1: the game's wound, the more health is gone the thicker.

import { hex, Rng, clamp, TAU } from "../../core/index.js";
import { meta as side } from "../../fx/status/rage.js";
import { billow, inked } from "../_lib.js";

const N = 8, F = 1 / 12, D = N * F;
export const COLORS = { // dark, body, light, glint
  ash: ["#736e70", "#a19b97", "#b8c1c7", "#dce0d8"],
  copper: ["#5e3726", "#7a4e3e", "#b0775a", "#dea683"],
  crimson: ["#4a1420", "#7d1e2b", "#b83035", "#e65745"],
};

export const meta = { ...side, duration: D, fps: 12, loop: true, options: { palette: COLORS.ash, thick: 0.6, width: 46, height: 84, seed: 3 } };
export const iso = {
  size: (o) => [o.width + 90, o.height + 110], origin: (o) => [o.width / 2 + 45, o.height + 72], dirs: 1, radius: 0,
  show: { hero: "berserker", variants: { "ash (now)": { palette: COLORS.ash }, copper: { palette: COLORS.copper }, "crimson (document)": { palette: COLORS.crimson } } },
};

export function create(o) {
  const C = o.palette.map(hex), W = o.width / 2, H = o.height, rng = new Rng(o.seed), m = 0.55 + 0.75 * o.thick;
  // two things rise: balls of steam off the shoulders and the back that swell and come apart, and thin waving lines of heat.
  // far: behind the body, up past the head; near: before it, below the knees
  const place = (i, near) => { const x = near ? rng.range(-1.2, 1.2) : ((i * 0.618 + 0.1) % 1) * 2.5 - 1.25; return { x, a: x * W, b: near ? W * rng.range(0.4, 0.8) * (1.3 - Math.abs(x) * 0.6) : -W * rng.range(0.2, 0.6) }; };
  const lines = Array.from({ length: Math.round(17 * m) }, (_, i) => {
    const near = i % 2 === 1, at = place(i, near);
    return { ...at, h: near ? 0 : rng.range(0, 0.5) * H, tall: near ? rng.range(10, 16) : rng.range(18, 28), born: (i * 3) % N, life: rng.int(5, 7), up: near ? rng.range(5, 9) : rng.range(14, 26), ph: rng.range(0, TAU), wide: i % 3 !== 0, wave: rng.range(0.2, 0.3) };
  });
  const balls = Array.from({ length: Math.round(17 * m) }, (_, i) => {
    const x = [-0.95, 0.95, -0.45, 0.5, 0][i % 5] + rng.range(-0.16, 0.16), side = Math.abs(x) > 0.7;
    return { a: x * W, b: -6 - 4 * (i % 3), h: (side ? rng.range(0.52, 0.66) : rng.range(0.74, 0.9)) * H, r: rng.range(6.4, 9) * (0.75 + 0.4 * o.thick), born: (i * 5) % N, life: N - (i % 2), up: rng.range(34, 50), out: Math.sign(x) * rng.range(2, 9), n: i };
  }).sort((p, q) => p.b - q.b);
  let t = 0;
  const layer = (p, far) => {
    const f = Math.round(t / F) % N;
    if (far) for (const s of [...balls].sort((p, q) => ((f - q.born + N) % N) - ((f - p.born + N) % N))) { // the old ones, high up, behind the new
      const age = (f - s.born + N) % N, u = age / s.life;
      if (u < 1) inked(p, (q) => billow(q.stand([s.a + s.out * u, s.b, s.h + s.up * u]), 0, 0, s.r * (0.55 + 0.6 * Math.sin(Math.min(1, u * 1.4) * 1.57)), [o.palette[0], o.palette[1], o.palette[2]], { seed: s.n, thin: clamp((u - 0.35) * 1.5) }), { ink: C[0] });
    }
    for (const s of lines) {
      const age = (f - s.born + N) % N, u = age / s.life;
      if (u >= 1 || s.b < 0 !== far) continue;
      const L = s.tall, from = L * clamp((u - 0.35) * 1.4), to = L * clamp(0.45 + u * 1.5);
      p.stand([s.a, s.b, s.h + s.up * u]);
      for (let r = Math.round(from); r <= to; r++) {
        const v = (r - from) / Math.max(1, to - from), x = Math.round(Math.sin(r * s.wave + s.ph - u * 3) * (0.8 + 2 * (r / L))), thick = s.wide && v > 0.12 && v < 0.78;
        p.px(x, -r, v < 0.1 || v > 0.9 ? C[1] : v > 0.25 && v < 0.6 && u < 0.6 ? C[3] : C[2]);
        if (thick) p.px(x + 1, -r, C[1]);
      }
    }
  };
  return { update: (dt) => { t += dt; }, back: (p) => layer(p, true), front: (p) => layer(p, false) };
}
