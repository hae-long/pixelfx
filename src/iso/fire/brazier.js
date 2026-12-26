// The beacon that Wildgrave's lord lights: an iron bowl of coals on three legs, flames, and the column of smoke that calls
// the militia. The side view's brazier, standing on the ground: a loop. lit: false is the same beacon gone cold. It is a thing
// that stands there, so all of it is in "back": it goes among the bodies by its foot, and the night darkens its iron.

import { cells, deep, hex, Rng, clamp, rand, smooth, TAU } from "../../core/index.js";
import { meta as side } from "../../fx/fire/brazier.js";
import { FIRE, INK, SMOKE, gleam, inked, puff, shining, tongue } from "../_lib.js";

const N = 8, F = 1 / 12, D = N * F;

export const meta = { ...side, duration: D, fps: 12, loop: true, options: { palette: FIRE, iron: ["#181d30", "#262d42", "#37415a", "#6c7c92"], smoke: SMOKE, rim: "#4a1420", soot: "#5e3726", coal: "#26181f", column: 96, lit: true, seed: 5 } };
export const iso = { palette: "lord", size: (o) => [130, 150 + o.column], origin: (o) => [70, 125 + o.column], dirs: 1, radius: 0, soft: true, show: { at: [62, 14, 0], hero: "lord" } };

const RIM = 46, BOWL = 21, HANG = 17; // the rim's height, its radius, how deep the bowl hangs

export function create(o) {
  const C = o.palette.map(hex), I = o.iron.map(hex), rng = new Rng(o.seed);
  const tongues = [[0, -9, 44, 9], [-10, -6, 34, 7.5], [10, -6, 36, 7.5], [-14, 1, 24, 6], [14, 1, 25, 6], [-5, 3, 33, 7], [6, 4, 30, 7], [0, 8, 20, 6]].map(([a, b, tall, w], i) => ({ a, b: deep(b), tall, w, lean: rng.range(-3, 1) - a * 0.14, n: i * 7 + o.seed }));
  const coals = Array.from({ length: 17 }, (_, i) => { const g = i * 2.39996, d = (BOWL - 4) * Math.sqrt((i + 0.4) / 17); return { a: Math.cos(g) * d, b: deep(Math.sin(g) * d), r: rng.range(2.4, 3.8), born: rng.int(0, N - 1), hot: rng.chance(0.6) }; }).sort((p, q) => p.b - q.b);
  // balls of smoke following one another up the column: each climbs from its place to the next one's in a loop
  const BALLS = 9;
  const sparks = Array.from({ length: 12 }, (_, i) => ({ a: rng.range(-12, 12), b: i % 2 ? 4 : -4, born: rng.int(0, N - 1), life: rng.int(4, 7), up: rng.range(34, 74), sway: rng.range(-16, 5), ph: rng.range(0, TAU) }));
  let t = 0;
  const frame = () => Math.round(t / F) % N;

  const leg = (q, g) => {
    const c = Math.cos(g), s = Math.sin(g), foot = [c * 21, deep(s * 21), 0], top = [c * 11, deep(s * 11), RIM - HANG * 0.75], [x0, y0] = q.spot(...top), [x1, y1] = q.spot(...foot);
    q.stand(top);
    const x = x1 - x0, y = y1 - y0;
    q.beam(0, 0, x, y, 4, I[1]);
    q.line(-1, 0, x - 1, y, I[s > 0.5 ? 3 : 2]);
    q.beam(x - 3, y, x + 3, y + 1, 3, I[1]); // the foot
    q.line(x - 3, y - 1, x + 2, y - 1, I[2]);
  };
  const bowl = (q) => {
    q.stand([0, 0, RIM]);
    for (let r = 0; r <= HANG; r++) {
      const w = BOWL * Math.sqrt(1 - (r / (HANG + 1.5)) ** 2), belly = BOWL * 0.5 * Math.sqrt(Math.max(0, 1 - (r / HANG) ** 2)) * 0.9;
      for (let x = Math.round(-w); x <= Math.round(w); x++) {
        const v = (x + w) / (2 * w), y = r + Math.round(belly * Math.sqrt(Math.max(0, 1 - (x / w) ** 2)));
        const band = r > 5 && r < 8;
        q.px(x, y, band ? (v < 0.3 ? I[3] : v < 0.7 ? I[2] : I[1]) : v < 0.12 ? I[2] : v < 0.26 ? I[3] : v < 0.6 ? I[2] : I[1]);
      }
    }
    for (const x of [-15, -7, 2, 11]) (q.px(x, 6 + Math.round(9 * Math.sqrt(1 - (x / BOWL) ** 2)), I[3]), q.px(x + 1, 7 + Math.round(9 * Math.sqrt(1 - (x / BOWL) ** 2)), I[0]));
  };
  const rim = (q) => { q.belt([0, 0, RIM]).circle(0, 0, BOWL + 1.5, I[3]); q.belt([0, 0, RIM]).circle(1, 1.5, BOWL, I[1]); q.belt([0, 0, RIM - 1]).circle(0, 0, BOWL - 2, hex(o.lit ? o.rim : o.coal)); };
  const column = (p) => {
    for (let i = BALLS - 1; i >= 0; i--) {
      const u = (i + frame() / N) / BALLS, h = RIM + 34 + u * (o.column + 14), r = 8 + 15 * Math.sqrt(u);
      puff(p.stand([Math.sin(u * 5 + 0.6) * 6 - 12 * u * u, -6, h]), 0, 0, r, u < 0.12 ? [o.smoke[0], o.soot, o.palette[0]] : o.smoke, { a: 0.86 * smooth(-0.04, 0.08, u) * (1 - smooth(0.4, 1, u)), seed: 12 + u * 2.4, rough: 0.9 });
    }
  };
  const embers = (p, hot) => {
    for (const c of coals) {
      const glow = o.lit && c.hot ? Math.max(0, Math.cos(((frame() - c.born) / N) * TAU)) : 0;
      if (hot && glow < 0.1) continue;
      p.stand([c.a, c.b, RIM + 1]).ellipse(0, 0, c.r, c.r * 0.7, o.lit ? C[glow > 0.4 ? 1 : 0] : I[0]);
      p.px(-1, -1, o.lit ? C[glow > 0.6 ? 3 : glow > 0.1 ? 2 : 1] : I[2]);
    }
  };
  const fire = (p) => {
    inked(p, (q) => { for (const s of tongues) tongue(q.stand([s.a, s.b, RIM]), t, D, s, C); }, { ink: hex(o.rim) });
    for (const s of sparks) {
      const age = (frame() - s.born + N) % N, u = age / s.life;
      if (u > 1) continue;
      p.stand([s.a + s.sway * u + Math.sin(age * 1.1 + s.ph) * 2, s.b, RIM + 16 + s.up * u]);
      p.px(0, 0, u < 0.4 ? C[4] : u < 0.75 ? C[3] : C[1]);
      if (u < 0.5) p.px(0, 1, C[2]);
    }
  };
  return {
    update: (dt) => { t += dt; },
    ground(p) { p.belt([2, 2, 0]).circle(0, 0, 19, p.ink ?? INK, 0.6); },
    back(p) {
      if (o.lit) column(p);
      inked(p, (q) => { leg(q, -Math.PI * 0.17); leg(q, -Math.PI * 0.83); });
      inked(p, (q) => { bowl(q); leg(q, Math.PI / 2); rim(q); }, { all: true });
      embers(p);
      if (o.lit) fire(p);
    },
    light(p) {
      if (!o.lit) return;
      const f = frame(), flick = 0.86 + 0.14 * rand(f, o.seed, 4);
      shining(p, 0.6, (q) => { embers(q, true); fire(q.stand()); });
      // on the ground, on what stands near, and up in the smoke
      gleam(p, cells(2.4), C[1], (d) => 0.62 * flick * (1 - d) ** 2 * smooth(0.08, 0.24, d)); // the bowl keeps it off its own feet
      p.stand([0, 0, RIM + 34]).glow(0, 0, 66, C[1], 0.42 * flick);
      p.stand([-2, -6, RIM + 58]).glow(0, 0, 40, C[1], 0.3 * flick);
    },
  };
}
