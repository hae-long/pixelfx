// The end of the rune circle's warning: the star is about to land. The lights run faster, their glow stays behind until the
// whole circle burns, and the star's own shadow gathers in the middle, smaller and denser with every frame. It starts
// where the loop starts, so the game can go from the last frame of rune-circle straight into it.

import { cells, clamp, hex } from "../../core/index.js";
import { meta as side } from "../../fx/arcane/rune-circle.js";
import { FIRE, brokenHoop, stage } from "../_lib.js";
import { F, N, runeCircle } from "./_circle.js";

const LAST = 9; // ten frames: with one loop before them, the 1.5 s the star takes to fall

export const meta = { ...side, name: "Rune Circle End", loop: false, duration: (LAST + 1) * F, fps: 12, options: { palette: FIRE, shadow: ["#181d30", "#0c1020"], radius: 4, inner: 0.5, seed: 8 } };
export const iso = { ...stage(80), dirs: 1, radius: (o) => o.radius, show: { t: 7 / 12 } };

export function create(o) {
  const R = cells(o.radius), S = hex(o.shadow[1]);
  let t = 0;
  const frame = () => Math.round(t / F), fall = () => Math.min(1, frame() / LAST);
  // the star's shadow: a thin ring that draws in and fills from its edge until it is a solid disc
  const under = (p) => {
    const u = fall(), r = R * (0.74 - 0.42 * u);
    brokenHoop(p, r, 4 + r * 0.62 * u ** 1.5, o.shadow, { gap: clamp(0.3 - 0.8 * u), n: 9, seed: 1, lump: 0.12 });
    if (u > 0.7) p.floor().circle(0, 0, r * 0.7, S);
  };
  const draw = runeCircle(o, { lap: () => (frame() / N) * (1 + 0.1 * frame()), frame, lit: () => Math.max(0, (fall() - 0.2) / 0.8) ** 1.4, under });
  const on = (fn) => (p) => { if (frame() <= LAST) fn(p); };
  return { update: (dt) => { t += dt; }, ground: on(draw.ground), back: on(draw.back), front: on(draw.front) };
}
