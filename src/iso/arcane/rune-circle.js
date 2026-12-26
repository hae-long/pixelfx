// A rune circle on the ground that shows where Wildgrave's falling star will land: the outer ring is its reach, the inner
// one the part that stuns. The side view's rings, runes, ticks, turning squares, chasing lights and motes, laid flat.
// It loops for as long as the star is on its way; rune-circle-end is the moment before it lands.

import { meta as side } from "../../fx/arcane/rune-circle.js";
import { FIRE, stage } from "../_lib.js";
import { F, N, runeCircle } from "./_circle.js";

export const meta = { ...side, duration: N * F, fps: 12, options: { palette: FIRE, dark: "#181d30", radius: 4, inner: 0.5, seed: 8 } };
export const iso = { palette: "mage", ...stage(110), dirs: 1, radius: (o) => o.radius, soft: true, show: { t: 1 / 3 } };

export function create(o) {
  let t = 0;
  return { update: (dt) => { t += dt; }, ...runeCircle(o, { now: () => t, lap: () => t / meta.duration }) };
}
