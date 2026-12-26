// The rune circle's drawing, shared by the loop (rune-circle) and its ending (rune-circle-end): rings, runes, ticks and turning
// squares on ground that smoulders, a wall of light standing on the outer ring, and motes that climb out of it.

import { cells, hex, Rng, clamp, ease, rand, smooth, TAU } from "../../core/index.js";
import { gleam, heavier, inked, isNear, lineOf, shining, veil } from "../_lib.js";

export const N = 8, F = 1 / 12; // a loop of 8 frames: the lights move on by four runes
const D = N * F, RUNES = 12, TICKS = 24, LIGHTS = 3, THIN = 1.1;
const SHINE = 0.42; // how much of its colour the circle gives off, lying in the dark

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
 * What a rune circle draws. clock, asked at every frame: now() the time in seconds, the same again after a loop; lap() how far
 * the lights have run, in loops; lit() 0..1 how much of the circle has caught the light (1: all of it); under(p) draws on the
 * ground below its lines.
 */
export function runeCircle(o, { now, lap, lit = () => 0, under }) {
  const wide = Math.max(1, lineOf(o.radius) / THIN), stroke = Math.sqrt(wide); // the runes would close up if they grew as much
  const C = o.palette.map(hex), R = cells(o.radius), RI = R * o.inner, RR = R * 0.875, rng = new Rng(o.seed * 5 + 1);
  const order = Array.from({ length: RUNES }, (_, i) => (i * 5 + Math.floor(i / 6)) % GLYPHS.length);
  const step = () => Math.round(now() / F) % N, breath = () => 0.88 + 0.12 * Math.sin((now() / D) * TAU);
  // motes on a slow helix. They live longer than the loop: as many of each are under way as fit into its life, a loop apart
  const motes = Array.from({ length: Math.round(5 * o.radius) }, () => ({ g: rng.range(0, TAU), d: rng.pick([1, 1, 0.875, 0.875, 0.6, 0.5]) * R, born: rng.range(0, D), life: rng.range(1.1, 1.9), turn: rng.range(0.2, 0.6), rise: rng.range(36, 92), big: rng.chance(0.3) }));
  const flying = () => motes.flatMap((m) => {
    const list = [];
    for (let age = (((now() - m.born) % D) + D) % D; age < m.life; age += D) {
      const u = age / m.life, g = m.g + m.turn * u, d = m.d * (1 - 0.16 * u);
      list.push({ big: m.big, u, g, at: [Math.cos(g) * d, Math.sin(g) * d, 2 + m.rise * ease.outQuad(u)], a: Math.min(1, u * 6) * (1 - smooth(0.55, 1, u)) });
    }
    return list;
  });
  // where the lights are, and how long ago one passed the angle g (0 now .. 1 a third of a turn ago)
  const head = () => (lap() * TAU) / LIGHTS;
  const since = (g) => (((((head() - g) / TAU) * LIGHTS) % 1 + 1) % 1) * (1 - lit());
  // how strongly the light that passed the angle g still shines there, len of the way to the next one; it swells just before it comes
  const trail = (g, len) => { const s = since(g); return Math.max(0, 1 - s / len, smooth(0.9, 1, s)); };
  const bar = (p, x0, y0, x1, y1, w, c) => p.beam(x0, y0, x1, y1, w, c);

  const lines = (q) => {
    const turn = lap() * TAU;
    // the outer ring: heavier on the near side, white-hot where a light runs, cooling behind it
    q.floor().shade(-R - 1, -R - 1, R + 1, R + 1, (x, y) => {
      const d = Math.hypot(x, y);
      if (d > R || d < R - 34 * wide) return;
      const g = Math.atan2(y, x), s = since(g), hot = s < 0.34 ? 1 - s / 0.34 : 0;
      const w = (3.4 * heavier(g, 1.3, 0.5) + hot * 5 * heavier(g, 1.1, 0.5)) * wide, v = (R - d) / w;
      if (v <= 1) return hot > 0.62 ? (v < 0.6 ? C[4] : C[3]) : hot > 0.2 ? (v < 0.5 ? C[4] : v < 0.8 ? C[3] : C[2]) : v < 0.45 ? C[2] : C[1];
    });
    // the band's inner edge and the inner ring, each cut by gaps so they read as strokes, not as a compass's circle
    for (const [r, n, w, gap, ph] of [[R * 0.775, 12, 2.2 * wide, 0.16, 0.5], [RI, 4, 4.4 * wide, 0.1, 0.5]])
      q.floor().shade(-r - 1, -r - 1, r + 1, r + 1, (x, y) => {
        const d = Math.hypot(x, y);
        if (d > r || d < r - w * 3) return;
        const g = Math.atan2(y, x), u = Math.abs((((g / TAU) * n + ph + n) % 1) - 0.5) * 2, th = w * 0.8 * heavier(g, 1.45, 0.5) * Math.min(1, (1 - gap - u) / 0.18 + 0.4);
        if (u > 1 - gap || r - d > th) return;
        return since(g) < 0.14 ? C[4] : r - d < th * 0.5 ? C[2] : C[1];
      });
    // three squares make a star of twelve points inside the inner ring, turning against the lights
    for (let k = 0; k < 3; k++)
      for (let j = 0; j < 4; j++) {
        const at = (i) => { const g = -turn / 12 + (k / 12) * TAU + (i / 4) * TAU, r = RI * 0.93; return [Math.cos(g) * r, Math.sin(g) * r]; };
        const [x0, y0] = at(j), [x1, y1] = at(j + 1), near = clamp((y0 + y1) / RI, 0, 1);
        bar(q.floor(), x0, y0, x1, y1, 2.2 * heavier(Math.asin(near), 1.1, 1) * wide, k ? C[1] : C[2]);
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
  };
  const ground = (p) => {
    // the ground darkens inside the circle, so that the lines stand out on it, smoulders towards the ring, and keeps the trail of each light
    veil(p, R, o.dark, (d) => 0.34 * (1 - smooth(0.86, 1, d)));
    veil(p, R, C[0], (d) => breath() * 0.44 * smooth(0.55, 0.95, d));
    veil(p, R, C[1], (d, g) => (d < 0.78 ? 0 : 0.55 * trail(g, 0.8) ** 1.6));
    under?.(p);
    inked(p, lines);
  };
  // a wall of light standing on the ring, a column of pixels at a time: high where a light has just been, flickering at its top
  const wall = (p, far) => {
    const [cx] = p.spot(0, 0, 0);
    for (let i = -Math.floor(R - 1); i <= R - 1; i++) {
      const s = Math.sqrt(1 - (i / R) ** 2) * (far ? -1 : 1), g = Math.atan2(s, i / R), hot = trail(g, 0.7), k = Math.round(cx + i);
      const h = (far ? 26 : 15) * (0.5 + 0.9 * hot ** 1.5) * (0.72 + 0.28 * rand(k >> 1, step())) * (0.8 + 0.2 * Math.sin(g * 9 + (now() / D) * TAU)), a = (0.3 + 0.42 * hot) * breath();
      p.stand([i, s * R, 0]);
      for (let y = 0; y < h; y++) { const v = y / h; p.dot(0, -y, v < 0.25 && hot > 0.5 ? C[3] : v < 0.55 ? C[2] : C[1], a * (1 - v) ** 1.3); }
    }
  };
  const standing = (p, far) => {
    wall(p, far);
    for (const m of flying()) {
      if (isNear(m.g) === far) continue;
      const n = m.big ? 7 : 4;
      p.stand(m.at).dot(0, 0, m.u < 0.45 ? C[4] : C[3], m.a);
      if (m.big) p.dot(1, 0, C[3], m.a * 0.8);
      for (let j = 1; j < n; j++) p.dot(0, j, j < 2 ? C[3] : C[2], m.a * (1 - j / n));
    }
  };
  return {
    ground,
    back: (p) => standing(p, true),
    front: (p) => standing(p, false),
    light(p) {
      // the lines themselves, the floor under them, the ring round the lights, the runes they pass, and the motes
      const G = C[1], k = 1 + 0.35 * lit();
      shining(p, SHINE, lines);
      gleam(p, R * 1.12, G, (d) => k * (0.17 * (1 - smooth(0.7, 1, d)) + 0.12 * (1 - smooth(0, 0.5, d))));
      gleam(p, R * 1.18, G, (d, g) => { const near = Math.abs(d * 1.18 - 1) / 0.17; return near < 1 ? k * (1 - near) ** 2 * (0.28 + 0.6 * trail(g, 0.5)) : 0; });
      p.floor().glowRing(0, 0, RI, 26, G, 0.26 * k);
      for (let i = 0; i < RUNES; i++) {
        const g = ((i + 0.5) / RUNES) * TAU;
        p.floor().glow(Math.cos(g) * RR, Math.sin(g) * RR, 34, C[2], 0.14 + 0.46 * trail(g, 0.5));
      }
      for (let i = 0; i < LIGHTS; i++) { const g = head() + (i / LIGHTS) * TAU; p.stand([Math.cos(g) * (R - 2), Math.sin(g) * (R - 2), 8]).glow(0, 0, 40, C[2], 0.7); }
      // a soft column over the middle
      for (let h = 0; h < 90; h += 15) p.stand([0, 0, h]).glow(0, 0, R * 0.4, C[1], 0.05 * k * breath() * (1 - h / 100));
      for (const m of flying()) p.stand(m.at).glow(0, 0, m.big ? 12 : 8, C[2], 0.55 * m.a);
    },
  };
}
