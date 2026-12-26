// Stunned, for Wildgrave's enemies: three stars going round the crown of the head on a level ring, seen as the head
// is: from the front and a little above. The far ones are smaller and duller and pass behind the near ones. The side view's stars and their trails; its
// birds are gone. One layer over the body, where the game puts what hangs over a head. height: the ring's, over the feet.

import { deep, hex, rand, TAU } from "../../core/index.js";
import { meta as side } from "../../fx/status/stunned.js";
import { FIRE, inked } from "../_lib.js";

const N = 8, F = 1 / 12, STARS = 3;

export const meta = { ...side, duration: N * F, fps: 12, loop: true, options: { palette: FIRE, height: 99, width: 50, seed: 1 } };
export const iso = { palette: "fire", size: (o) => [o.width + 40, o.height + 50], origin: (o) => [o.width / 2 + 20, o.height + 30], dirs: 1, radius: 0, lift: (o) => o.height };

export function create(o) {
  const C = o.palette.map(hex), R = o.width / 2;
  let t = 0;
  // five points; turned a little back and forth so it doesn't look like a coin
  const star = (q, r, tilt, near) => {
    const at = (i, m) => { const g = -Math.PI / 2 + tilt + (i / 10) * TAU, d = (i % 2 ? 0.46 : 1) * r * m; return [Math.cos(g) * d, Math.sin(g) * d]; };
    const all = (m) => Array.from({ length: 10 }, (_, i) => at(i, m));
    q.poly(all(1), C[near ? 3 : 2]);
    for (let i = 0; i < 10; i++) if (i % 2 === 1) q.poly([[0, 0], at(i, 1), at((i + 1) % 10, 1)], C[near ? (i > 2 && i < 6 ? 2 : 3) : i > 2 && i < 6 ? 1 : 2]); // the shaded side of each point
    q.circle(-0.4, -0.6, r * 0.34, C[near ? 4 : 3]);
  };
  return {
    update: (dt) => { t += dt; },
    over(p) {
      const f = Math.round(t / F) % N, turn = (f / N / STARS) * TAU;
      const pos = (g) => [Math.cos(g) * R, deep(Math.sin(g) * R), o.height + Math.sin(g * 2) * 1.5];
      // the trails: a line along the ring, thinning out behind each star
      for (let i = 0; i < STARS; i++) {
        const g0 = turn + (i / STARS) * TAU;
        for (let j = 0; j < 26; j++) {
          const g = g0 - 0.3 - j * 0.036, u = j / 26, [x, y, h] = pos(g);
          if (u > 0.55 && rand(j, i) < (u - 0.4)) continue;
          p.stand([x, y, h]).px(0, 0, u < 0.3 ? C[3] : u < 0.65 ? C[2] : C[1]);
          if (u < 0.4 && Math.sin(g) > 0) p.px(0, 1, C[1]);
        }
      }
      const stars = Array.from({ length: STARS }, (_, i) => turn + (i / STARS) * TAU).sort((a, b) => Math.sin(a) - Math.sin(b));
      for (const g of stars) {
        const near = Math.sin(g);
        inked(p, (q) => star(q.stand(pos(g)), 6.6 + 1.7 * near, Math.sin(g * 3) * 0.22, near > -0.35), { all: true });
      }
    },
    light(p) {
      const turn = ((Math.round(t / F) % N) / N / STARS) * TAU;
      for (let i = 0; i < STARS; i++) {
        const g = turn + (i / STARS) * TAU, near = Math.sin(g), at = (x) => [Math.cos(x) * R, deep(Math.sin(x) * R), o.height + Math.sin(x * 2) * 1.5];
        p.stand(at(g)).glow(0, 0, 15 + 3 * near, C[2], 0.5 + 0.12 * near);
        p.stand(at(g - 0.6)).glow(0, 0, 9, C[1], 0.24);
      }
    },
  };
}
