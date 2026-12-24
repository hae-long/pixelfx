// Not an effect: a test card for the quarter view. Everything on it has a place Wildgrave's scene can confirm: circles of
// 1 and 2 cells on the ground, an arrow for the direction with a tick on the body's right hand, posts standing round the
// body, grit thrown evenly all round, a shaft flying ahead at the height of the chest, a mark over the head.
//
//   node tools/render.mjs _calibrate --view iso --layers --sheet

import { cells, GroundParticles, P, Rng, hex, TAU, WHITE } from "../core/index.js";

const R = cells(2), POST = 40, HEAD = 104, CHEST = 44;
const NEAR = hex("#f7c53b"), FAR = hex("#a85a28"), BLUE = hex("#78aee6"), DEEP = hex("#254b85"), RED = hex("#e65745"), EDGE = hex("#0c1020");

export const meta = {
  name: "Quarter-view test card", desc: "Circles, posts, grit and a shaft at known places on the ground, to check the projection.",
  tags: ["test"], size: [320, 260], origin: [160, 160], duration: 1.5, loop: false, fps: 30, bg: "ground", options: { seed: 3 },
};
export const iso = { size: [320, 260], origin: [160, 160], dirs: 8, radius: 2 };

export function create(o, view) {
  const ps = new GroundParticles({ rng: new Rng(o.seed), gravity: 2 });
  // the same throw in 32 directions: what lands draws an ellipse twice as wide as it is high
  for (let i = 0; i < 32; i++) {
    const g = (i / 32) * TAU;
    ps.toss(P.GRIT, [0, 0, 0], [Math.cos(g) * 250, Math.sin(g) * 250, 330], 1.3, i % 2 ? NEAR : WHITE, 2);
  }
  const over = (t) => t >= meta.duration;
  const posts = (p, t, far) => {
    if (over(t)) return;
    for (let i = 0; i < 8; i++) {
      const g = (i / 8) * TAU, a = Math.cos(g) * R, b = Math.sin(g) * R;
      if (b < -1e-6 !== far) continue;
      p.stand([a, b, 0]).rect(-1, -POST * Math.cos(Math.PI / 6), 3, POST * Math.cos(Math.PI / 6), far ? FAR : NEAR);
    }
    ps.draw(p.stand(), far ? "back" : "front");
    // the shaft goes behind the body when it flies away from the viewer
    const at = view.at(cells(1) + 40 * t, 0, CHEST);
    if (at[1] < -1e-6 !== far) return;
    p.along(at).beam(-44, 0, 0, 0, 5, EDGE);
    p.along(at).beam(-43, 0, -1, 0, 3, (u) => (u > 0.8 ? WHITE : RED));
  };
  return {
    update: (dt) => ps.update(dt),
    ground(p, t) {
      if (over(t)) return;
      p.floor().glow(0, 0, R, DEEP, 0.5);
      p.hoop(cells(1), BLUE);
      p.hoop(R, BLUE);
      // the arrow ends on the 1-cell circle
      const L = cells(1);
      p.facing().poly([[20, -3], [L - 16, -3], [L - 16, -10], [L, 0], [L - 16, 10], [L - 16, 3], [20, 3]], BLUE);
      p.facing().rect(-3, 20, 6, 12, RED);
    },
    back: (p, t) => posts(p, t, true),
    front: (p, t) => posts(p, t, false),
    over(p, t) {
      if (over(t)) return;
      p.stand([0, 0, HEAD]).tri(-6, -9, 6, -9, 0, 0, NEAR);
    },
  };
}
