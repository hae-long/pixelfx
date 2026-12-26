// Steam rising off a raging body, for Wildgrave's berserker. The side view's aura and rising steam, round the feet and up
// behind the shoulders; before the body it stays low. Grey, by the user's decision, and so in none of the
// palettes: red means danger from the enemy in the game, and the red eyes belong to the hero's own picture. thick 0..1: the game's wound, the more health is gone the thicker.

import { deep, hex, Rng, clamp, ease, smooth, TAU } from "../../core/index.js";
import { meta as side } from "../../fx/status/rage.js";
import { offBody, puff, shining } from "../_lib.js";

const N = 8, F = 1 / 12, D = N * F;
export const COLORS = { // dark, body, light, glint
  ash: ["#736e70", "#a19b97", "#b8c1c7", "#dce0d8"],
  copper: ["#5e3726", "#7a4e3e", "#b0775a", "#dea683"],
  crimson: ["#4a1420", "#7d1e2b", "#b83035", "#e65745"],
};

export const meta = { ...side, duration: D, fps: 12, loop: true, options: { palette: COLORS.ash, thick: 0.6, width: 46, height: 84, seed: 3 } };
export const iso = {
  size: (o) => [o.width + 100, o.height + 130], origin: (o) => [o.width / 2 + 50, o.height + 92], dirs: 1, radius: 0, soft: true,
  show: { hero: "berserker", variants: { "ash (now)": { palette: COLORS.ash }, copper: { palette: COLORS.copper }, "crimson (document)": { palette: COLORS.crimson } } },
};

export function create(o) {
  const C = o.palette.map(hex), W = o.width / 2, H = o.height, rng = new Rng(o.seed), m = 0.55 + 0.75 * o.thick;
  // two things rise: balls of steam off the shoulders and the back that swell and thin out, and thin waving lines of heat.
  // far: behind the body, up past the head; near: before it, below the knees
  const place = (i, near) => { const x = near ? rng.range(-1.2, 1.2) : ((i * 0.618 + 0.1) % 1) * 2.5 - 1.25; return { x, a: x * W, b: deep(near ? W * rng.range(0.4, 0.8) * (1.3 - Math.abs(x) * 0.6) : -W * rng.range(0.2, 0.6)) }; };
  const lines = Array.from({ length: Math.round(17 * m) }, (_, i) => {
    const near = i % 2 === 1, at = place(i, near);
    return { ...at, h: near ? 0 : rng.range(0, 0.5) * H, tall: near ? rng.range(10, 16) : rng.range(18, 28), born: (i * 3) % N, life: rng.int(6, 8), up: near ? rng.range(5, 9) : rng.range(14, 26), ph: rng.range(0, TAU), wide: i % 3 !== 0, wave: rng.range(0.2, 0.3) };
  });
  // they live longer than the loop: each is on the way twice, once young and once old
  const balls = Array.from({ length: Math.round(22 * m) }, (_, i) => {
    const x = [-0.95, 0.95, -0.45, 0.5, 0][i % 5] + rng.range(-0.16, 0.16), out = Math.abs(x) > 0.7;
    return { a: x * W, b: -6 - 4 * (i % 3), h: (out ? rng.range(0.4, 0.62) : rng.range(0.66, 0.86)) * H, r: rng.range(8, 11.5) * (0.75 + 0.4 * o.thick), born: (i * 5) % N, life: rng.int(12, 15), up: rng.range(44, 66), out: Math.sign(x) * rng.range(3, 12), n: i };
  });
  // a little of it creeps along the ground, round the feet
  const low = Array.from({ length: Math.round(9 * m) }, (_, i) => ({ g: i * 2.39996 + 0.4, r: rng.range(6, 9), born: (i * 3) % N, life: rng.int(11, 14), n: i + 40 }));
  let t = 0;
  const f = () => Math.round(t / F) % N;
  const ages = (s) => [0, 1].map((i) => ((f() - s.born + N) % N) / s.life + (i * N) / s.life).filter((u) => u < 1);
  const layer = (p, far) => {
    const all = [];
    if (far) for (const s of balls) for (const u of ages(s)) all.push([u, [s.a + s.out * u, s.b, s.h + s.up * ease.outQuad(u)], s.r * (0.6 + 0.85 * u), 0.66, s.n, 1]);
    for (const s of low) for (const u of ages(s)) {
      const d = W * (0.9 + 0.7 * u), at = [Math.cos(s.g) * d, deep(Math.sin(s.g) * d * 0.9), 3 + 9 * u];
      if (at[1] < 0 === far) all.push([u, at, s.r * (0.7 + 0.7 * u), 0.5, s.n, 0.66]);
    }
    all.sort((x, y) => y[0] - x[0]); // the old ones, high up, behind the new
    for (const [u, at, r, a, n, flat] of all) puff(p.stand(at), 0, 0, r, o.palette.slice(0, 3), { a: a * smooth(-0.05, 0.12, u) * (1 - smooth(0.3, 1, u)), seed: n + u * 0.4, flat });
    for (const s of lines) {
      const u = ((f() - s.born + N) % N) / s.life;
      if (u >= 1 || s.b < 0 !== far) continue;
      const L = s.tall, from = L * clamp((u - 0.35) * 1.4), to = L * clamp(0.45 + u * 1.5), a = 1 - smooth(0.45, 1, u);
      p.stand([s.a, s.b, s.h + s.up * u]);
      for (let r = Math.round(from); r <= to; r++) {
        const v = (r - from) / Math.max(1, to - from), x = Math.round(Math.sin(r * s.wave + s.ph - u * 3) * (0.8 + 2 * (r / L)));
        p.dot(x, -r, v < 0.1 || v > 0.9 ? C[1] : v > 0.25 && v < 0.6 ? C[3] : C[2], a);
        if (s.wide && v > 0.12 && v < 0.78) p.dot(x + 1, -r, C[1], a);
      }
    }
  };
  return {
    update: (dt) => { t += dt; },
    back: (p) => layer(p, true),
    front: (p) => layer(p, false),
    // it gives off no light of its own, only a faint sheen, so that it can be told at night and the body has an edge
    light(p) {
      const beat = 0.85 + 0.15 * Math.cos((t / D) * TAU);
      shining(p, 0.42, (q) => layer(q, true), (x, y) => offBody(x, y, W * 1.9, H));
      p.stand([0, 0, H * 0.62]).glow(0, 0, H * 0.72, C[1], 0.16 * beat);
      p.floor().glow(0, 0, W * 2, C[1], 0.14 * beat);
    },
  };
}
