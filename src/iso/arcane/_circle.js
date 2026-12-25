// The rune circle's drawing, shared by the loop (rune-circle) and its ending (rune-circle-end).

import { cells, hex, Rng, clamp, rand, smooth, TAU } from "../../core/index.js";
import { gleam, inked, isNear, nearness } from "../_lib.js";

export const N = 8, F = 1 / 12; // a loop of 8 frames: the lights move on by four runes
const RUNES = 12, TICKS = 24, LIGHTS = 3, THIN = 1.1;

// angular runes as strokes in a box 2 wide and 4 high, their feet toward the centre
const GLYPHS = [
  [[0, 2, 0, 0], [0, 0, -1, -1], [-1, -1, 0, -2], [0, -2, 1, -1], [1, -1, 0, 0]],
  [[-1, -2, 1, -2], [1, -2, -1, 2], [-1, 2, 1, 2], [1, 2, -1, -2]],
  [[-0.7, 2, -0.7, -2], [-0.7, -1.8, 0.9, -0.8], [-0.7, 0, 0.9, 1]],
  [[1, -2, -1, 0], [-1, 0, 1, 2], [0.4, -0.7, 0.4, 0.7]],
  [[0, -2, 0, 2], [-1, -2, -1, -0.2], [-1, -0.2, 0, 0.8], [1, -2, 1, -0.2], [1, -0.2, 0, 0.8]],
  [[0, -2, 0, 2], [-1, 0, 0, -1.1], [0, -1.1, 1, 0], [1, 0, 0, 1.1], [0, 1.1, -1, 0]],
];

/**
 * What a rune circle draws. clock, asked at every frame: lap() how far the lights have run, in loops; frame() the number of
 * the frame; lit() 0..1 how much of the circle has caught the light (1: all of it); under(p) draws on the ground below it.
 * line: how many px its thinnest line has on the screen, the others growing with it. light(p, k) is the glow of it all.
 */
export function runeCircle(o, { lap, frame, lit = () => 0, under, line = 1 }) {
  const wide = Math.max(1, line / THIN), stroke = Math.sqrt(wide); // the runes would close up if they grew as much
  const C = o.palette.map(hex), R = cells(o.radius), RI = R * o.inner, RR = R * 0.875, rng = new Rng(o.seed);
  const order = Array.from({ length: RUNES }, (_, i) => (i * 5 + Math.floor(i / 6)) % GLYPHS.length);
  const motes = Array.from({ length: Math.round(9 * o.radius) }, (_, i) => ({
    g: rng.range(0, TAU), d: rng.pick([R, R, RR, RR, RI]) * rng.range(0.97, 1.01), born: rng.int(0, N - 1), life: rng.int(4, N - 1), rise: rng.range(30, 64), len: rng.range(2, 6), turn: rng.range(0.03, 0.1),
  }));
  // where the lights are, and how long ago one passed the angle g (0 now .. 1 a third of a turn ago)
  const head = () => (lap() * TAU) / LIGHTS;
  const since = (g) => (((((head() - g) / TAU) * LIGHTS) % 1 + 1) % 1) * (1 - lit());

  // how strongly the light that passed the angle g still shines there, len of the way to the next one; it swells just before it comes
  const trail = (g, len) => { const s = since(g); return Math.max(0, 1 - s / len, smooth(0.9, 1, s)); };

  const bar = (p, x0, y0, x1, y1, w, c) => p.beam(x0, y0, x1, y1, w, c);
  return {
    head, trail,
    ground(p) {
      const turn = lap() * TAU;
      under?.(p);
      inked(p, (q) => {
        // the outer ring: heavier on the near side, white-hot where a light runs, cooling behind it
        q.floor().shade(-R - 1, -R - 1, R + 1, R + 1, (x, y) => {
          const d = Math.hypot(x, y);
          if (d > R || d < R - 34 * wide) return;
          const g = Math.atan2(y, x), s = since(g), hot = s < 0.34 ? 1 - s / 0.34 : 0, near = Math.max(0, Math.sin(g));
          const w = (3.4 + 5.4 * near + hot * (5 + 6 * near)) * wide, v = (R - d) / w;
          if (v <= 1) return hot > 0.62 ? (v < 0.6 ? C[4] : C[3]) : hot > 0.2 ? (v < 0.5 ? C[4] : v < 0.8 ? C[3] : C[2]) : v < 0.45 ? C[2] : C[1];
        });
        // the band's inner edge and the inner ring, each cut by gaps so they read as strokes, not as a compass's circle
        for (const [r, n, w, gap, ph] of [[R * 0.775, 12, 2.2 * wide, 0.16, 0.5], [RI, 4, 4.4 * wide, 0.1, 0.5]])
          q.floor().shade(-r - 1, -r - 1, r + 1, r + 1, (x, y) => {
            const d = Math.hypot(x, y);
            if (d > r || d < r - w * 3) return;
            const g = Math.atan2(y, x), u = Math.abs((((g / TAU) * n + ph + n) % 1) - 0.5) * 2, th = w * (0.8 + 1.5 * Math.max(0, Math.sin(g))) * Math.min(1, (1 - gap - u) / 0.18 + 0.4);
            if (u > 1 - gap || r - d > th) return;
            return since(g) < 0.14 ? C[4] : r - d < th * 0.5 ? C[2] : C[1];
          });
        // three squares make a star of twelve points inside the inner ring, turning against the lights
        for (let k = 0; k < 3; k++)
          for (let j = 0; j < 4; j++) {
            const at = (i) => { const g = -turn / 12 + (k / 12) * TAU + (i / 4) * TAU, r = RI * 0.93; return [Math.cos(g) * r, Math.sin(g) * r]; };
            const [x0, y0] = at(j), [x1, y1] = at(j + 1), near = clamp((y0 + y1) / RI, 0, 1);
            bar(q.floor(), x0, y0, x1, y1, (2.2 + 2.4 * near) * wide, k ? C[1] : C[2]);
          }
        q.floor().circle(0, 0, RI * 0.13, C[2]);
        q.floor().circle(0, 0, RI * 0.07, C[4]);
        // ticks round the inside of the inner band
        for (let i = 0; i < TICKS; i++) {
          const g = ((i + lap()) / TICKS) * TAU, c = Math.cos(g), s = Math.sin(g), r = R * 0.7, L = i % 2 ? 9 : 17;
          bar(q.floor(), c * r, s * r, c * (r - L), s * (r - L), (3.2 + Math.max(0, s) * 1.6) * wide, since(g) < 0.12 ? C[4] : i % 2 ? C[1] : C[2]);
        }
        // the runes, their feet to the centre; one flares as a light goes by
        for (let i = 0; i < RUNES; i++) {
          const g = ((i + 0.5) / RUNES) * TAU, c = Math.cos(g), s = Math.sin(g), a = since(g), big = R * 0.034 * (1 + (stroke - 1) * 0.3), w = R * 0.017 * stroke;
          q.plane([-s, c, 0], [-c, -s, 0], [c * RR, s * RR, 0]);
          for (const [x0, y0, x1, y1] of GLYPHS[order[i]]) bar(q, x0 * big, y0 * big, x1 * big, y1 * big, w, a < 0.26 ? C[4] : a < 0.5 ? C[3] : C[2]);
        }
      });
    },
    back: (p) => rise(p, true),
    front: (p) => rise(p, false),
    light(p) {
      // the floor under it, the ring round the lights, the runes they pass, and the wisps and motes
      const G = C[1];
      gleam(p, R * 1.12, G, (d) => 0.17 * (1 - smooth(0.7, 1, d)) + 0.12 * (1 - smooth(0, 0.5, d)));
      gleam(p, R * 1.18, G, (d, g) => { const near = Math.abs(d * 1.18 - 1) / 0.17; return near < 1 ? (1 - near) ** 2 * (0.28 + 0.6 * trail(g, 0.5)) : 0; });
      p.floor().glowRing(0, 0, RI, 26, G, 0.26);
      for (let i = 0; i < RUNES; i++) {
        const g = ((i + 0.5) / RUNES) * TAU;
        p.floor().glow(Math.cos(g) * RR, Math.sin(g) * RR, 34, C[2], 0.14 + 0.46 * trail(g, 0.5));
      }
      for (let i = 0; i < LIGHTS; i++) { const g = head() + (i / LIGHTS) * TAU; p.stand([Math.cos(g) * (R - 2), Math.sin(g) * (R - 2), 8]).glow(0, 0, 40, C[2], 0.7); }
    },
    motesLight(p) {
      for (const m of motes) { const w = moteAt(m); if (w) p.stand(w.at).glow(0, 0, 8, C[2], 0.5 * (1 - w.u)); }
    },
  };

  function moteAt(m) {
    const age = (frame() % N - m.born + N) % N, u = age / m.life, g = m.g + m.turn * age, d = m.d * (1 - 0.05 * u);
    return u > 1 ? null : { u, g, at: [Math.cos(g) * d, Math.sin(g) * d, 2 + m.rise * u * (1.6 - 0.6 * u)] };
  }

  // wisps standing on the lights and motes lifting off the rings
  function rise(p, far) {
    const f = frame() % N;
    inked(p, (q) => {
      for (let i = 0; i < LIGHTS; i++)
        for (let j = 0; j < 7; j++) {
          const g = head() + (i / LIGHTS) * TAU - j * 0.045;
          if (isNear(g) === far) continue;
          const h = (22 - j * 2.6) * (0.55 + 0.6 * rand(j, f, i)) * (0.75 + 0.35 * nearness(g)), w = j < 4 ? 2 : 1;
          q.stand([Math.cos(g) * (R - 2), Math.sin(g) * (R - 2), 0]);
          for (let x = -w; x <= w; x++) q.line(x, 1, x + (Math.abs(x) === w ? 0 : -1), -h * (1 - Math.abs(x) / (w + 0.7)), (u) => (u > 0.7 ? C[2] : Math.abs(x) === w ? C[2] : u > 0.4 ? C[3] : C[4]));
        }
      for (const m of motes) {
        const w = moteAt(m);
        if (!w || isNear(w.g) === far) continue;
        const { u } = w;
        q.stand(w.at);
        const L = Math.max(0, Math.round(m.len * (1 - u)));
        q.line(0, 0, 0, L, (v) => (v > 0.6 ? C[1] : u < 0.5 ? C[4] : C[3]));
        if (L > 2) q.px(1, 1, C[2]);
      }
    });
  }
}
