// The end of the rune circle's warning: the star is about to land. The lights run faster, their glow stays behind until the
// whole circle burns, and the star's own shadow gathers in the middle, smaller and denser with every frame. It starts
// where the loop starts, so the game can go from the last frame of rune-circle straight into it.

import { cells, smooth } from "../../core/index.js";
import { meta as side } from "../../fx/arcane/rune-circle.js";
import { FIRE, stage, veil } from "../_lib.js";
import { F, N, runeCircle } from "./_circle.js";

const LAST = 9; // ten frames: with one loop before them, the 1.5 s the star takes to fall

export const meta = { ...side, name: "Rune Circle End", loop: false, duration: (LAST + 1) * F, fps: 12, options: { palette: FIRE, dark: "#181d30", shadow: ["#181d30", "#0c1020"], radius: 4, inner: 0.5, seed: 8 } };
export const iso = { palette: "mage", ...stage(110), dirs: 1, radius: (o) => o.radius, soft: true, show: { t: 7 / 12 } };

export function create(o) {
  const R = cells(o.radius);
  let t = 0;
  const frame = () => Math.round(t / F), fall = () => Math.min(1, frame() / LAST);
  // the star's shadow: wide and faint at first, it draws in and turns solid
  const under = (p) => {
    const u = fall(), r = R * (0.8 - 0.44 * u);
    if (!u) return;
    veil(p, r, o.shadow[0], (d) => (0.2 + 0.72 * u) * (1 - smooth(0.55 + 0.35 * u, 1, d)));
    veil(p, r * 0.72, o.shadow[1], (d) => u * u * (1 - smooth(0.7, 1, d)));
  };
  const draw = runeCircle(o, { now: () => t, lap: () => (frame() / N) * (1 + 0.1 * frame()), lit: () => Math.max(0, (fall() - 0.2) / 0.8) ** 1.4, under });
  const on = (fn) => (p) => { if (frame() <= LAST) fn(p); };
  return { update: (dt) => { t += dt; }, ground: on(draw.ground), back: on(draw.back), front: on(draw.front), light: on(draw.light) };
}
