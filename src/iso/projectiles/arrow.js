// An arrow in flight for Wildgrave's ranger, drawn for each of 16 directions. It flies level at chest height, so it gets
// shorter as it turns toward the viewer or away; its shadow runs along the ground below. The pivot is on the ground right
// under the point. The side view's broadhead, fluttering feathers and streaks of air, cut from shapes for every angle.

import { camera, hex, rand } from "../../core/index.js";
import { meta as side } from "../../fx/projectiles/arrow.js";
import { inked } from "../_lib.js";

const N = 4, F = 1 / 12, L = 46; // the arrow's length on the ground

export const meta = {
  ...side, duration: N * F, fps: 12,
  options: { feather: ["#4a1420", "#7d1e2b", "#b83035", "#e65745"], wood: ["#422624", "#9c6034", "#c28246"], steel: ["#505e78", "#8e9aab", "#dce0d8"], wind: ["#6c7c92", "#b8c1c7", "#dce0d8"], shadow: "#181d30", height: 44, seed: 3 },
};
export const iso = { palette: "ranger", size: [260, 240], origin: [130, 150], dirs: 16, radius: 0, ramps: { wind: "metal" }, lift: (o) => o.height, show: { at: [140, 0, 0], t: 0, hero: "ranger" } };

export function create(o, view) {
  const FE = o.feather.map(hex), W = o.wood.map(hex), ST = o.steel.map(hex), A = o.wind.map(hex), q = view.squash;
  // which side of the shaft faces the light, in local y (across the shaft, on the screen)
  const up = Math.sin(view.screen) - Math.cos(view.screen) > 0 ? 1 : -1;
  const len = L * q, head = 6 + 5 * q, vane = 5 + 6 * q; // round things shrink less than long ones
  let t = 0;
  return {
    update: (dt) => { t += dt; },
    ground(p) {
      const s = hex(o.shadow), [f0, f1] = view.forward, { depth } = camera();
      p.stand().line(-f0 * L, -f1 * L * depth, -f0 * 3, -f1 * 3 * depth, s);
      p.aim().poly([[-head * 0.8, -1.6], [0, 0], [-head * 0.8, 1.6]], s);
    },
    front(p) {
      const f = Math.round(t / F) % N, at = [0, 0, o.height];
      // air peeling off the head and the feathers, each streak sliding back and thinning
      for (let i = 0; i < 8; i++) {
        const u = ((f + i * 1.7 + rand(i, o.seed)) % N) / N, tail = i % 4 !== 0, from = tail ? -len * 0.9 - 34 * u * q : -head - 4 - 26 * u * q, y = (i % 2 ? 1 : -1) * (tail ? 0.6 + 1.3 * (i % 3) + 1.2 * u : 3.6 + 1.6 * u);
        const l = (10 + 12 * rand(i, o.seed, 2)) * (0.6 + 0.6 * u) * (0.35 + 0.65 * q);
        if (u > 0.9) continue;
        p.aim(at).line(from, y, from - l, y * 1.15, (v) => (u < 0.45 && v < 0.6 ? A[2] : v < 0.65 && u < 0.75 ? A[1] : A[0]));
      }
      inked(p, (g) => {
        g.aim(at);
        // the shaft: a lit line over a dark one
        g.line(-len + 1, up < 0 ? 1 : -1, -head + 1, up < 0 ? 1 : -1, W[0]);
        g.line(-len, 0, -head + 1, 0, (v) => (Math.floor(v * 9) % 4 === 1 ? W[2] : W[1]));
        // two vanes swept back from the shaft, their tips fluttering
        for (const s of [-1, 1]) {
          const lit = s === up, flap = [0, 1, -0.6, 0.6][(f + (s > 0 ? 1 : 0)) % N], w = 3.3 + flap * 0.6;
          g.poly([[-len + vane, 0], [-len + vane * 0.45, s * w], [-len - 3 * q - 1, s * (w + 0.3)], [-len - 1, 0]], lit ? FE[3] : FE[2]);
          g.poly([[-len + vane * 0.62, 0], [-len + vane * 0.2, s * w * 0.62], [-len - 1.5, s * w * 0.5], [-len, 0]], lit ? FE[2] : FE[1]);
        }
        g.line(-len - 2, 0, -len + vane, 0, W[0]);
        // the binding and the broadhead: one bevel in the light, one in the shade
        g.line(-head - 2, -1, -head - 2, 1, FE[2]);
        g.poly([[0, 0], [-head, up * 3.9], [-head * 0.74, 0]], ST[2]);
        g.poly([[0, 0], [-head, -up * 3.9], [-head * 0.74, 0]], ST[1]);
        g.line(-head * 0.8, 0, -1.5, 0, ST[2]);
        g.dot(-head + 0.5, -up * 3.2, ST[0]);
        // now and then the blade catches the light
        if (f === 1) (g.line(-head * 0.5, up * 4, -head * 0.5, up * 6, ST[2]), g.line(-head * 0.5 - 1.6, up * 4.4, -head * 0.5 + 1.6, up * 4.4, ST[2]));
      }, { all: true });
    },
    // hardly any: enough to follow it through the dark, brighter when the blade catches the light
    light(p) {
      const f = Math.round(t / F) % N;
      p.aim([0, 0, o.height]).glow(-head * 0.6, 0, 15, A[1], f === 1 ? 0.42 : 0.26);
      for (const [x, r, k] of [[-len * 0.6, 13, 0.16], [-len, 12, 0.13], [-len - 18 * q, 10, 0.08]]) p.glow(x, 0, r, A[0], k);
    },
  };
}
