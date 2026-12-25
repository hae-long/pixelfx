// A rune circle on the ground that shows where Wildgrave's falling star will land: the outer ring is its reach, the inner
// one the part that stuns. The side view's rings, runes, ticks, turning squares, chasing lights and motes, laid flat.
// It loops for as long as the star is on its way; rune-circle-end is the moment before it lands. The long drawing has the side
// view's four seconds, a wall of light standing on the ring and motes that take their time, for exports that allow it.

import { cells, hex, Rng, ease, rand, smooth, TAU } from "../../core/index.js";
import { meta as side } from "../../fx/arcane/rune-circle.js";
import { FIRE, isNear, shining, stage, veil } from "../_lib.js";
import { F, N, runeCircle } from "./_circle.js";

export const meta = { ...side, duration: N * F, fps: 12, options: { palette: FIRE, radius: 4, inner: 0.5, seed: 8 } };
export const iso = { ...stage(80), dirs: 1, radius: (o) => o.radius, long: side.duration, line: true, show: { t: 1 / 3 } };

const SHINE = 0.42; // how much of its colour the circle gives off, lying in the dark

export function create(o, { spec }) {
  let t = 0;
  const clock = { lap: () => t / meta.duration, frame: () => Math.round(t / F), line: spec.line }, update = (dt) => { t += dt; };
  if (spec.long) return { update, ...lasting(o, clock, () => t) };
  const { ground, back, front, light, motesLight } = runeCircle(o, clock);
  return { update, ground, back, front, light: (p) => (shining(p, SHINE, ground), light(p), motesLight(p)) };
}

function lasting(o, clock, now) {
  const C = o.palette.map(hex), R = cells(o.radius), D = iso.long, rng = new Rng(o.seed * 5 + 1);
  const breath = () => 0.85 + 0.15 * Math.sin((now() / D) * TAU * 4);
  // motes on a slow helix, each with its own time, all of them home again when the loop closes
  const motes = Array.from({ length: Math.round(28 * o.radius) }, () => ({ g: rng.range(0, TAU), d: rng.pick([1, 1, 0.875, 0.875, 0.6, 0.5]) * R, born: rng.range(0, D), life: rng.range(1.2, 2.2), turn: rng.range(0.25, 0.7), rise: rng.range(40, 105), big: rng.chance(0.3) }));
  const at = (m) => {
    const u = (((now() - m.born) % D) + D) % D / m.life;
    if (u >= 1) return null;
    const g = m.g + m.turn * u, d = m.d * (1 - 0.16 * u);
    return { u, g, at: [Math.cos(g) * d, Math.sin(g) * d, 2 + m.rise * ease.outQuad(u)], a: Math.min(1, u * 6) * (1 - smooth(0.55, 1, u)) };
  };
  const circle = runeCircle(o, {
    ...clock,
    under(p) {
      // the ground darkens inside the circle, so that the lines stand out on it, and smoulders towards the ring
      veil(p, R, "#181d30", (d) => 0.34 * (1 - smooth(0.86, 1, d)));
      veil(p, R, C[0], (d) => breath() * (0.12 + 0.3 * smooth(0.5, 1, d) + 0.22 * (1 - smooth(0, 0.42, d))));
      // the trail each light leaves in the band of runes
      veil(p, R, C[1], (d, g) => (d < 0.78 ? 0 : 0.55 * circle.trail(g, 0.8) ** 1.6));
    },
  });
  // a wall of light standing on the ring, a column of pixels at a time: high where a light has just been, flickering at its top
  const wall = (p, far) => {
    const [cx] = p.spot(0, 0, 0), step = Math.floor(now() * 12 + 1e-6) % Math.round(D * 12);
    for (let i = -Math.floor(R - 1); i <= R - 1; i++) {
      const s = Math.sqrt(1 - (i / R) ** 2) * (far ? -1 : 1), g = Math.atan2(s, i / R), hot = circle.trail(g, 0.7), k = Math.round(cx + i);
      const h = (far ? 26 : 15) * (0.5 + 0.9 * hot ** 1.5) * (0.72 + 0.28 * rand(k >> 1, step)) * (0.8 + 0.2 * Math.sin(g * 9 + (now() / D) * TAU * 3)), a = (0.3 + 0.42 * hot) * breath();
      p.stand([i, s * R, 0]);
      for (let y = 0; y < h; y++) { const v = y / h; p.dot(0, -y, v < 0.25 && hot > 0.5 ? C[3] : v < 0.55 ? C[2] : C[1], a * (1 - v) ** 1.3); }
    }
  };
  const drift = (p, far) => {
    for (const m of motes) {
      const w = at(m);
      if (!w || isNear(w.g) === far) continue;
      const n = m.big ? 7 : 4;
      p.stand(w.at).dot(0, 0, w.u < 0.45 ? C[4] : C[3], w.a);
      if (m.big) p.dot(1, 0, C[3], w.a * 0.8);
      for (let j = 1; j < n; j++) p.dot(0, j, j < 2 ? C[3] : C[2], w.a * (1 - j / n));
    }
  };
  return {
    ground: circle.ground,
    back(p) { wall(p, true); drift(p, true); },
    front(p) { wall(p, false); drift(p, false); },
    light(p) {
      shining(p, SHINE, circle.ground);
      circle.light(p);
      // a soft column over the middle, and the motes
      for (let h = 0; h < 90; h += 15) p.stand([0, 0, h]).glow(0, 0, R * 0.4, C[1], 0.05 * breath() * (1 - h / 100));
      for (const m of motes) { const w = at(m); if (w) p.stand(w.at).glow(0, 0, m.big ? 12 : 8, C[2], 0.55 * w.a); }
    },
  };
}
