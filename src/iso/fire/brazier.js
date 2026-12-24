// The beacon that Wildgrave's lord lights: an iron bowl of coals on three legs, flames, and the column of smoke that calls
// the militia. The side view's brazier, standing on the ground: a loop. lit: false is the same beacon gone cold.

import { hex, Rng, clamp, rand, TAU } from "../../core/index.js";
import { meta as side } from "../../fx/fire/brazier.js";
import { FIRE, INK, SMOKE, billow, inked, tongue } from "../_lib.js";

const N = 8, F = 1 / 12, D = N * F;

export const meta = { ...side, duration: D, fps: 12, loop: true, options: { palette: FIRE, iron: ["#181d30", "#262d42", "#37415a", "#6c7c92"], smoke: SMOKE, column: 96, lit: true, seed: 5 } };
export const iso = { size: (o) => [120, 130 + o.column], origin: (o) => [60, 105 + o.column], dirs: 1, radius: 0, show: { at: [62, 14, 0], hero: "lord" } };

const RIM = 46, BOWL = 21, DEEP = 17; // the rim's height, its radius on the ground plane, how deep the bowl hangs

export function create(o) {
  const C = o.palette.map(hex), I = o.iron.map(hex), rng = new Rng(o.seed);
  const tongues = [[0, -9, 44, 9], [-10, -6, 34, 7.5], [10, -6, 36, 7.5], [-14, 1, 24, 6], [14, 1, 25, 6], [-5, 3, 33, 7], [6, 4, 30, 7], [0, 8, 20, 6]].map(([a, b, tall, w], i) => ({ a, b, tall, w, lean: rng.range(-3, 1) - a * 0.14, n: i * 7 + o.seed }));
  const coals = Array.from({ length: 17 }, (_, i) => { const g = i * 2.39996, d = (BOWL - 4) * Math.sqrt((i + 0.4) / 17); return { a: Math.cos(g) * d, b: Math.sin(g) * d, r: rng.range(2.4, 3.8), born: rng.int(0, N - 1), hot: rng.chance(0.6) }; }).sort((p, q) => p.b - q.b);
  // balls of smoke following one another up the column: each climbs from its place to the next one's in a loop
  const balls = 5, smoke = Array.from({ length: balls }, (_, i) => i);
  const sparks = Array.from({ length: 12 }, (_, i) => ({ a: rng.range(-12, 12), b: i % 2 ? 4 : -4, born: rng.int(0, N - 1), life: rng.int(4, 7), up: rng.range(34, 74), sway: rng.range(-16, 5), ph: rng.range(0, TAU) }));
  let t = 0;
  const frame = () => Math.round(t / F) % N;

  const leg = (q, g) => {
    const c = Math.cos(g), s = Math.sin(g), foot = [c * 21, s * 21, 0], top = [c * 11, s * 11, RIM - DEEP * 0.75], [x0, y0] = q.spot(...top), [x1, y1] = q.spot(...foot);
    q.stand(top);
    const x = x1 - x0, y = y1 - y0;
    q.beam(0, 0, x, y, 4, I[1]);
    q.line(-1, 0, x - 1, y, I[s > 0.5 ? 3 : 2]);
    q.beam(x - 3, y, x + 3, y + 1, 3, I[1]); // the foot
    q.line(x - 3, y - 1, x + 2, y - 1, I[2]);
  };
  const bowl = (q) => {
    q.stand([0, 0, RIM]);
    for (let r = 0; r <= DEEP; r++) {
      const w = BOWL * Math.sqrt(1 - (r / (DEEP + 1.5)) ** 2), belly = BOWL * 0.5 * Math.sqrt(Math.max(0, 1 - (r / DEEP) ** 2)) * 0.9;
      for (let x = Math.round(-w); x <= Math.round(w); x++) {
        const v = (x + w) / (2 * w), y = r + Math.round(belly * Math.sqrt(Math.max(0, 1 - (x / w) ** 2)));
        const band = r > 5 && r < 8;
        q.px(x, y, band ? (v < 0.3 ? I[3] : v < 0.7 ? I[2] : I[1]) : v < 0.12 ? I[2] : v < 0.26 ? I[3] : v < 0.6 ? I[2] : I[1]);
      }
    }
    for (const x of [-15, -7, 2, 11]) (q.px(x, 6 + Math.round(9 * Math.sqrt(1 - (x / BOWL) ** 2)), I[3]), q.px(x + 1, 7 + Math.round(9 * Math.sqrt(1 - (x / BOWL) ** 2)), I[0]));
  };
  const rim = (q) => { q.floor([0, 0, RIM]).circle(0, 0, BOWL + 1.5, I[3]); q.floor([0, 0, RIM]).circle(1, 1.5, BOWL, I[1]); q.floor([0, 0, RIM - 1]).circle(0, 0, BOWL - 2, hex(o.lit ? "#4a1420" : "#26181f")); };
  return {
    update: (dt) => { t += dt; },
    ground(p) { p.floor([2, 2, 0]).circle(0, 0, 19, INK); },
    front(p) {
      const f = frame(), u0 = (f / N);
      if (o.lit) for (const i of smoke.slice().reverse()) {
        const u = (i + u0) / balls, h = RIM + 38 + u * o.column, r = (7 + 11 * Math.sin(Math.min(1, u * 1.25) * 1.9)) * (u > 0.8 ? 1 - (u - 0.8) * 2.6 : 1);
        inked(p, (q) => billow(q.stand([Math.sin(u * 5 + 0.6) * 6 - 10 * u * u, -6, h]), 0, 0, r, u < 0.14 ? [o.smoke[0], "#5e3726", o.palette[0]] : o.smoke, { seed: 12, thin: clamp((u - 0.55) * 1.7) }));
      }
      inked(p, (q) => { leg(q, -Math.PI * 0.17); leg(q, -Math.PI * 0.83); });
      inked(p, (q) => { bowl(q); leg(q, Math.PI / 2); rim(q); }, { all: true });
      for (const c of coals) {
        const glow = o.lit && c.hot ? Math.max(0, Math.cos(((f - c.born) / N) * TAU)) : 0;
        p.stand([c.a, c.b, RIM + 1]).ellipse(0, 0, c.r, c.r * 0.7, o.lit ? C[glow > 0.4 ? 1 : 0] : I[0]);
        p.px(-1, -1, o.lit ? C[glow > 0.6 ? 3 : glow > 0.1 ? 2 : 1] : I[2]);
      }
      if (!o.lit) return;
      inked(p, (q) => { for (const s of tongues) tongue(q.stand([s.a, s.b, RIM]), t, D, s, C); }, { ink: hex("#4a1420") });
      for (const s of sparks) {
        const age = (f - s.born + N) % N, u = age / s.life;
        if (u > 1) continue;
        p.stand([s.a + s.sway * u + Math.sin(age * 1.1 + s.ph) * 2, s.b, RIM + 16 + s.up * u]);
        p.px(0, 0, u < 0.4 ? C[4] : u < 0.75 ? C[3] : C[1]);
        if (u < 0.5) p.px(0, 1, C[2]);
      }
    },
  };
}
