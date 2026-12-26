// A boulder comes down: for the stone of Wildgrave's catapult that stuns. The side view's flash, dent, cracks, racing
// fronts, rocks and dust, thrown out over a real circle; the front is a crest of broken earth that stops at the reach. After
// half a second only the cracks are left, cooling, and the dust drifting off them.

import { cells, hex, Rng, clamp, ease, rand, smooth, TAU } from "../../core/index.js";
import { meta as side } from "../../fx/impacts/ground-slam.js";
import { DUST, EARTH, FIRE, STONE, boulder, brokenHoop, heading, inked, puff, shining, splinter, stage, thrown, veil } from "../_lib.js";

const F = 1 / 12, END = 1.6;

export const meta = { ...side, duration: END, fps: 12, options: { palette: FIRE, earth: EARTH, dust: DUST, stone: STONE, radius: 2.5, seed: 5 } };
export const iso = { palette: "engineer", ...stage(130, 40), dirs: 1, radius: (o) => o.radius, soft: true, tail: 7 * F, show: { t: 1 / 6 } };

export function create(o) {
  const H = o.palette.map(hex), E = o.earth.map(hex), S = o.stone.map(hex), R = cells(o.radius), k = o.radius / 2.5, rng = new Rng(o.seed);
  const front = (t) => R * [0.24, 0.6, 0.84, 0.95, 1, 1, 1][Math.min(6, Math.round(t / F))];

  // cracks: jagged walks out from the dent, forked
  const walk = (g, d, L, w) => {
    const pts = [[Math.cos(g) * d, Math.sin(g) * d, w]];
    for (let s = 0, a = g; s < L; ) {
      const step = rng.range(9, 19) * k, [x, y] = pts[pts.length - 1];
      a = g + rng.range(-0.75, 0.75);
      s += step;
      pts.push([x + Math.cos(a) * step, y + Math.sin(a) * step, w * Math.max(0, 1 - s / L)]);
    }
    return pts;
  };
  const cracks = Array.from({ length: 9 }, (_, i) => {
    const g = ((i + rng.range(-0.28, 0.28)) / 9) * TAU + 0.2, main = walk(g, R * 0.1, R * rng.range(0.52, 0.8), 7), paths = [main];
    for (let j = 2; j < main.length - 2; j += 2) if (rng.chance(0.7)) paths.push(walk(g + rng.sign() * rng.range(0.5, 0.9), 0, R * rng.range(0.1, 0.24), 4).map(([x, y, w]) => [x + main[j][0], y + main[j][1], w]));
    return paths;
  });
  // slabs of ground heaved up along the front
  const slabs = Array.from({ length: Math.round(34 * k) }, (_, i, n = Math.round(34 * k)) => ({ g: ((i + rng.range(0.1, 0.9)) / n) * TAU, h: rng.range(9, 25), w: rng.range(8, 21), j: rng.range(-0.3, 0.3), q: rng.range(0.93, 1), last: rng.int(3, 4) }));
  const rocks = Array.from({ length: Math.round(17 * k) }, (_, i) => {
    const g = i * 2.39996 + rng.range(-0.3, 0.3), up = rng.range(260, 560), sp = (R * rng.range(0.25, 0.85)) / (up / 750); // it lands inside the reach
    return { at: [Math.cos(g) * 14, Math.sin(g) * 14, 4], v: [Math.cos(g) * sp, Math.sin(g) * sp, up], r: i < 5 ? rng.range(6, 9) : rng.range(2.6, 5), a: rng.range(0, TAU), va: rng.range(-9, 9), s: i };
  });
  const grit = Array.from({ length: Math.round(70 * k) }, () => {
    const g = rng.range(0, TAU), up = rng.range(120, 460), sp = Math.min(520, (R * rng.range(0.2, 0.95)) / (up / 750));
    return { at: [Math.cos(g) * 10, Math.sin(g) * 10, 2], v: [Math.cos(g) * sp, Math.sin(g) * sp, up], c: rng.int(3, 5), big: rng.chance(0.4), hot: rng.chance(0.3) };
  });
  const dust = [
    ...Array.from({ length: Math.round(28 * k) }, (_, i) => ({ g: ((i + rng.range(0.2, 0.8)) / Math.round(28 * k)) * TAU, from: 0.62, to: rng.range(0.8, 0.94), r: rng.range(14, 21), t0: rng.range(0.1, 0.2), life: rng.range(0.65, 1.15), up: 5, a: 0.56 })),
    ...Array.from({ length: 12 }, (_, i) => ({ g: (i / 12) * TAU + rng.range(-0.2, 0.2), from: 0.12, to: rng.range(0.24, 0.5), r: rng.range(16, 25), t0: 0.06, life: rng.range(0.7, 1.25), up: 9, a: 0.6 })),
    // the column that stands up behind the blow
    ...Array.from({ length: 12 }, (_, i) => ({ g: -Math.PI / 2 + rng.range(-1.2, 1.2), from: 0.05, to: 0.14, r: rng.range(17, 25), t0: 0.05 + 0.018 * i, life: rng.range(0.75, 1.25), up: 10 + i * 8, a: 0.66 })),
  ].map((d, i) => ({ ...d, n: i, drift: rng.range(3, 10) })).sort((p, q) => Math.sin(p.g) * p.to - Math.sin(q.g) * q.to);
  let t = 0;
  const frame = () => Math.round(t / F);

  const standing = (p, far) => {
    const f = frame(), r = front(t);
    // the crest: wedges of earth leaning outward, tallest while the wave is young, low on the near side
    if (f >= 1 && f <= 4) inked(p, (q) => {
      for (const s of slabs) {
        const c = Math.cos(s.g), n = Math.sin(s.g);
        if (n < 0 !== far || f > s.last) continue;
        const h = s.h * [0, 1.15, 1, 0.66, 0.34][f] * (1 - 0.3 * Math.max(0, n)), w = s.w * (0.75 + 0.25 * k), lean = c * h * 0.55;
        q.stand([c * r * s.q, n * r * s.q, 0]);
        // a broken slab: a lit face, a dark side, its torn top edge the brightest
        const x = w * s.j, a = [-w * 0.55, 2], b = [-w * 0.42 + lean * 0.8, -h * (0.62 + s.j)], t0 = [x + lean, -h], d = [w * 0.44 + lean * 0.7, -h * (0.6 - s.j)], e = [w * 0.55, 1], m = [x * 0.6 + w * 0.12, 3];
        q.poly([a, b, t0, m], E[4]);
        q.poly([m, t0, d, e], E[2]);
        if (h > 7) (q.line(...b, ...t0, E[5]), q.line(m[0] - w * 0.2, 0, x + lean * 0.6 - w * 0.12, -h * 0.5, E[3]));
      }
    });
    for (const d of dust) {
      const u = (t - d.t0) / d.life;
      if (u < 0 || u >= 1 || Math.sin(d.g) < 0 !== far) continue;
      const out = R * (d.from + (d.to - d.from) * ease.outCubic(clamp(u * 1.7))), low = d.up < 10;
      puff(p.stand([Math.cos(d.g) * out + d.drift * u, Math.sin(d.g) * out, d.up * (1 + 0.6 * u) + 3]), 0, 0, d.r * k * (0.62 + 0.75 * ease.outQuad(u)), o.dust, { a: d.a * smooth(0, 0.08, u) * (1 - smooth(0.25, 1, u)), seed: d.n + u * 0.4, flat: low ? 0.6 : 0.88 });
    }
    inked(p, (q) => {
      for (const b of rocks) {
        const s = thrown(b.at, b.v, t + F * 0.5);
        if (s.at[1] < 0 !== far || (b.r < 5 && s.down && s.since > 0.5)) continue;
        boulder(q.stand([s.at[0], s.at[1], s.at[2] + b.r * 0.6]), 0, 0, b.r, b.a + b.va * Math.min(t, s.down ? t - s.since : t), S, b.s);
      }
    }, { a: fade() });
    if (f < 7) inked(p, (q) => {
      for (const g of grit) {
        const s = thrown(g.at, g.v, t + F * 0.5);
        if (s.at[1] < 0 !== far || (s.down && s.since > F * 1.2)) continue;
        q.stand(s.at);
        if (f < 3 && g.hot) splinter(q, 0, 0, heading(s.v), 9 - f * 2, H[4], H[2]);
        else (q.px(0, 0, E[g.c]), g.big && (q.px(1, 0, E[3]), q.px(0, 1, E[3])));
      }
    });
  };
  const fade = () => 1 - smooth(0.85, END - 0.1, t), heat = () => clamp(1.12 - t / 1.05);
  // the cracks: open, hot from the middle outward, cooling back to it. only: just what glows in them
  const splits = (p, only) => {
    const reach = [0.45, 0.85][frame()] ?? 1, h = heat(), a = fade();
    for (const paths of cracks)
      for (const pts of paths)
        for (let i = 1; i < pts.length; i++) {
          const [x0, y0, w0] = pts[i - 1], [x1, y1, w1] = pts[i], d = Math.hypot(x1, y1) / R, w = (w0 + w1) / 2, hot = h - d * 0.9;
          if (d > reach * 0.85) break;
          if (w < 0.7) continue;
          if (!only) {
            p.floor([0, 2.4, 0]).line(x0, y0, x1, y1, E[4], a); // the lit lip on the near side
            p.floor().beam(x0, y0, x1, y1, Math.max(2, w), E[0], a);
          }
          if (hot > 0) p.floor().beam(x0, y0, x1, y1, Math.max(1.6, w * 0.5), H[hot > 0.62 ? 4 : hot > 0.45 ? 3 : hot > 0.3 ? 2 : hot > 0.14 ? 1 : 0], a);
        }
  };
  const wave = (q) => brokenHoop(q, front(t), Math.max(2.4, 16 - 26 * t) * k, frame() < 2 ? [H[4], H[3], H[2], E[4]] : [E[5], E[4], E[3]], { gap: 0.75 * smooth(0.12, 0.6, t), n: 11, seed: 4, lump: 0.45 });
  const blow = (q) => {
    const pts = (m) => Array.from({ length: 22 }, (_, i) => { const g = (i / 22) * TAU + 0.07, d = R * m * (i % 2 ? 0.2 : 0.42 + 0.3 * rand(i, o.seed)); return [Math.cos(g) * d, Math.sin(g) * d]; });
    if (frame() === 0) (q.floor().poly(pts(1.15), H[2]), q.floor().poly(pts(0.85), H[4]));
    else q.floor().poly(pts(0.62), H[3]);
  };

  return {
    update: (dt) => { t += dt; },
    ground(p) {
      const f = frame(), a = fade(), h = heat();
      if (a <= 0) return;
      veil(p, R * 0.5, E[0], (d) => 0.36 * a * Math.min(1, t * 9) * (1 - smooth(0.4, 1, d)));
      if (f > 0 && t < 0.65) inked(p, wave, { a: 1 - smooth(0.25, 0.64, t) }); // the wave's foot
      splits(p);
      // the dent
      const m = 0.19, rim = (z) => Array.from({ length: 14 }, (_, i) => { const g = (i / 14) * TAU, d = R * z * (0.85 + 0.3 * rand(i, o.seed, 2)); return [Math.cos(g) * d, Math.sin(g) * d]; });
      p.floor([0, 3, 0]).poly(rim(m * 1.12), E[4], a);
      p.floor().poly(rim(m * 1.08), E[1], a);
      p.floor([0, -2, 0]).poly(rim(m * 0.84), E[0], a);
      if (h > 0.2) p.floor([0, 2, 0]).poly(rim(m * 0.6 * h), H[h > 0.85 ? 4 : h > 0.65 ? 2 : h > 0.4 ? 1 : 0], a);
      // the blow: long points along the ground, white-hot for one frame
      if (f < 2) inked(p, blow);
    },
    back: (p) => standing(p, true),
    front: (p) => standing(p, false),
    light(p) {
      const f = frame(), a = fade(), hot = Math.exp(-t / 0.18);
      shining(p, f ? 0.55 * a : 0.3, (q) => { splits(q, true); if (f > 0 && f < 3) wave(q); if (f < 2) blow(q); });
      p.floor().glow(0, 0, R * 1.5, H[1], 0.6 * hot);
      p.floor().glow(0, 0, R * 0.95, H[1], 0.42 * heat() * a);
      if (f > 0 && t < 0.6) p.floor().glowRing(0, 0, front(t), 30, H[1], 0.42 * (1 - smooth(0.08, 0.55, t)));
      p.stand([0, 0, 24 * k]).glow(0, 0, R * 0.8, H[1], 0.36 * hot);
    },
  };
}
