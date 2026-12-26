// Effects laid out on the ground in three dimensions and projected onto Wildgrave's screen, through one of two cameras:
// "topdown", the game's (since 2026-12-26), and "iso", the quarter view it had before. The files keep the older one's name.
// How to write an effect: docs/WILDGRAVE_VIEW.md. The numbers belong to Wildgrave (docs/adr/0006-front-facing-top-down.md);
// `node tools/iso.mjs verify` compares them with its files.
//
// World: a runs right along the ground, b runs along the ground toward the viewer, h goes up. (0, 0, 0) is the pivot: the
// feet, or the effect's centre on the floor. One unit along a is one pixel of the 1920 x 1080 screen.

import { hex } from "./color.js";
import { Painter } from "./painter.js";
import { Particles, Bits } from "./sim.js";

/** The pitch the game's bodies are drawn at, in both views: it says how much of a height shows, and of a body's depth. */
export const PITCH = Math.PI / 6;
/**
 * The cameras. tile: one cell of the ground on the screen, in pixels; cell: the world units along its side; depth: how much of a
 * length toward the viewer shows; rise: how much of a height. body: how much of its depth something wrapped round a body keeps
 * next to what lies on the ground. From above the ground is seen as it is, but the bodies on it still show their fronts.
 */
export const CAMERAS = {
  topdown: { name: "topdown", tile: [48, 48], cell: 48, depth: 1, rise: Math.cos(PITCH), body: Math.sin(PITCH) },
  iso: { name: "iso", tile: [96, 48], cell: 96 / Math.SQRT2, depth: 0.5, rise: Math.cos(PITCH), body: 1 },
};
let cam = CAMERAS.topdown;
/** The camera everything here is seen through: the game's, unless lookThrough() has changed it. */
export const camera = () => cam;
/** Look through another camera from now on. Returns the name of the one before. An effect made with createFx brings its own. */
export function lookThrough(name) {
  if (!Object.hasOwn(CAMERAS, name)) throw new Error(`unknown view "${name}": use ${Object.keys(CAMERAS).join(" or ")}`);
  const before = cam.name;
  cam = CAMERAS[name];
  return before;
}
/** Do something with another camera, and go back to the one before. */
export function through(name, fn) {
  const before = lookThrough(name);
  try {
    return fn();
  } finally {
    cam = CAMERAS[before];
  }
}

/** World units across n cells: a ground circle of radius cells(n) covers a range of n cells. */
export const cells = (n) => n * cam.cell;
/** A world point on the screen, relative to the pivot: [x, y], y down. */
export const project = (a, b, h = 0) => [a, b * cam.depth - h * cam.rise];
/** How far toward the viewer something b deep sits that wraps a body: flames round the feet, stars round a head. */
export const deep = (b) => b * cam.body;

// ---- directions
/** The 8 ways a body faces, 45 degrees apart on the ground, in the order of Wildgrave's sheets. */
export const FACINGS = ["down", "down_right", "right", "up_right", "up", "up_left", "left", "down_left"];
/** 16 ways a projectile flies, 22.5 degrees apart on the screen from right, clockwise: Wildgrave's weapon angles. */
export const ANGLES = Array.from({ length: 16 }, (_, i) => `angle_${i}`);
/** The rows of a sheet with 1, 8 or 16 directions. */
export function dirNames(n) {
  const names = { 1: ["omni"], 8: FACINGS, 16: ANGLES }[n];
  if (!names) throw new Error(`directions must be 1, 8 or 16, not ${n}`);
  return names;
}

const clean = (v) => (Math.abs(v) < 1e-12 ? 0 : v);
/**
 * A direction by name. theta: its angle on the ground, screen: its angle on the screen (radians, 0 right, clockwise);
 * squash: how much a length along it shrinks on the screen (from above, not at all). forward and right (the body's right hand)
 * are unit vectors on the ground; at(x, y, h) is the world point x ahead, y to the right and h up. For what is held or wrapped
 * round a body, about(x, y, h) is the same point as deep as a body is; past(x, y, h) lies between: x runs along the ground, y
 * goes round the body, as the air does on both sides of a charge. "omni" looks right.
 */
export function viewOf(name = "omni") {
  let theta = 0;
  if (FACINGS.includes(name)) theta = Math.PI / 2 - (FACINGS.indexOf(name) * Math.PI) / 4;
  else if (ANGLES.includes(name)) {
    const s = (ANGLES.indexOf(name) * Math.PI) / 8;
    theta = Math.atan2(clean(Math.sin(s)) / cam.depth, clean(Math.cos(s)));
  } else if (name !== "omni") throw new Error(`unknown direction "${name}": use ${FACINGS.join(", ")}, angle_0..angle_15 or omni`);
  const c = clean(Math.cos(theta)), s = clean(Math.sin(theta)), { depth, body } = cam;
  return {
    name, theta, screen: Math.atan2(s * depth, c), squash: Math.hypot(c, s * depth),
    forward: [c, s, 0], right: [clean(-s), c, 0],
    at: (x, y = 0, h = 0) => [x * c - y * s, x * s + y * c, h],
    about: (x, y = 0, h = 0) => [x * c - y * s, (x * s + y * c) * body, h],
    past: (x, y = 0, h = 0) => [x * c - y * s, x * s + y * c * body, h],
  };
}

// ---- the painter
const ZERO = [0, 0, 0];
const call = (v, ...args) => (typeof v === "function" ? v(...args) : v);

// the matrix m takes local points to the screen; flat: light lies in the plane too
function setPlane(p, m, at, flat) {
  const det = m[0] * m[3] - m[1] * m[2];
  if (Math.abs(det) < 0.02) throw new Error("this plane is seen edge-on from here: draw it with lines between projected points");
  p.m = m; p.det = det; p.flat = flat;
  [p.tx, p.ty] = p.spot(...at);
  p.sn = 1; // rect() takes its per-cell shortcut at 0, which only holds for an unturned plane
  return p;
}
// light that lies in the plane: pools and rings on the floor
function pool(p, x0, y0, x1, y1, r, c, k, dist) {
  if (r < 1 || k <= 0.004) return;
  p.each(x0 - r, y0 - r, x1 + r, y1 + r, (x, y, sx, sy) => {
    const f = 1 - dist(x, y) / r;
    if (f > 0) p.add(sx, sy, c, f * f * k);
  });
}

/**
 * A painter whose local space is a plane in the world. Pick the plane, then draw with the usual calls:
 *   stand(at)      upright, facing the viewer, 1:1, y down on the screen: crystals, flames, sprites, particles (the default)
 *   floor(at)      on the ground: x is a, y is b. Circles are what they are on the ground: round from above, ellipses in the quarter view
 *   belt(at)       level, but round a body: x is a, y is as deep as a body is. Circles are ellipses in both views
 *   facing(at)     on the ground, turned: x runs ahead, y to the body's right hand. Give `at` a height for a swing
 *   plane(u, v, at) any plane, spanned by the world vectors u (local x) and v (local y)
 *   aim(at)        upright, turned to the direction's angle on the screen: things that are round, or short
 *   along(at)      the same, shortened by the camera: shafts, beams, trails
 * `at` is the world point local (0, 0) sits on. Lines and dots stay 1 px in every plane; filled shapes are cut from the
 * plane pixel by pixel. A loop of dots that fills an area on the side view leaves gaps on a stretched plane: use shapes.
 */
export class IsoPainter extends Painter {
  reset() {
    super.reset();
    this.soft = false; this.lamps = null; this.ink = null;
    return this.begin(0, 0, viewOf());
  }
  // soft: what is half there is drawn half transparent instead of dithered. The colours never mix: where two lie over each
  // other the stronger one stays and only their alphas add up, so every pixel keeps a colour that was asked for
  put(sx, sy, c, a = 1) {
    if (this.soft && a * this.fade < 1) this.blendPx(sx, sy, c, a);
    else super.put(sx, sy, c, a);
  }
  blendPx(sx, sy, c, a) {
    if (!this.soft) return super.blendPx(sx, sy, c, a);
    a *= this.fade;
    if (!c || a <= 0.004) return;
    const x = sx - this.ox, y = sy - this.oy;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = y * this.w + x, d = this.C[i], under = ((d >>> 24) / 255) * (1 - a);
    this.C[i] = ((Math.round((a + under) * 255) << 24) | ((a >= under ? c : d) & 0xffffff)) >>> 0;
  }
  // lamps: a list that gets every round glow as { x, y, rx, ry, c, k }, from the pivot; lamps.more is set when there is other light
  add(sx, sy, c, k) {
    if (this.lamps && !this.round) this.lamps.more = true;
    super.add(sx, sy, c, k);
  }
  /** Put the pivot at (x, y) in frame space, looking in a direction. */
  begin(x, y, view) {
    this.X = x; this.Y = y; this.view = view;
    return this.stand();
  }
  /** The frame-space point of a world point. */
  spot(a, b, h = 0) {
    const [x, y] = project(a, b, h);
    return [this.X + x, this.Y + y];
  }
  stand(at = ZERO) {
    setPlane(this, [1, 0, 0, 1], at, false);
    this.tx = Math.round(this.tx); this.ty = Math.round(this.ty); this.sn = 0;
    return this;
  }
  floor(at = ZERO) { return setPlane(this, [1, 0, 0, cam.depth], at, true); }
  belt(at = ZERO) { return setPlane(this, [1, 0, 0, cam.depth * cam.body], at, true); }
  facing(at = ZERO) { return this.plane(this.view.forward, this.view.right, at); }
  plane(u, v, at = ZERO) {
    const p = project(...u), q = project(...v);
    return setPlane(this, [p[0], q[0], p[1], q[1]], at, true);
  }
  aim(at = ZERO, squash = 1) {
    const c = clean(Math.cos(this.view.screen)), s = clean(Math.sin(this.view.screen));
    return setPlane(this, [c * squash, -s, s * squash, c], at, false);
  }
  along(at = ZERO) { return this.aim(at, this.view.squash); }

  toX(x, y) { return this.tx + this.m[0] * x + this.m[1] * y; }
  toY(x, y) { return this.ty + this.m[2] * x + this.m[3] * y; }
  fromX(sx, sy) { return (this.m[3] * (sx - this.tx) - this.m[1] * (sy - this.ty)) / this.det; }
  fromY(sx, sy) { return (this.m[0] * (sy - this.ty) - this.m[2] * (sx - this.tx)) / this.det; }
  cellX(x, y) { return Math.floor(this.toX(x, y)); }
  cellY(x, y) { return Math.floor(this.toY(x, y)); }

  // upright planes keep the painter's round glow
  glow(x, y, r, c, k = 0.5) {
    const strength = k * this.fade * this.lightK;
    if (r < 1 || strength <= 0.004) return;
    this.round = !this.flat || (this.m[0] === 1 && !this.m[1] && !this.m[2]); // a circle, or the ground's ellipse
    if (this.lamps && this.round) this.lamps.push({ x: this.toX(x, y) - this.X, y: this.toY(x, y) - this.Y, rx: r, ry: this.flat ? r * this.m[3] : r, c, k: strength });
    if (!this.flat) super.glow(x, y, r, c, k);
    else pool(this, x, y, x, y, r, c, k, (px, py) => Math.hypot(px - x, py - y));
    this.round = false;
  }
  glowRing(x, y, R, r, c, k = 0.5) {
    if (!this.flat) return super.glowRing(x, y, R, r, c, k);
    pool(this, x - R, y - R, x + R, y + R, r, c, k, (px, py) => Math.abs(Math.hypot(px - x, py - y) - R));
  }
  glowLine(x0, y0, x1, y1, r, c, k = 0.5) {
    if (!this.flat) return super.glowLine(x0, y0, x1, y1, r, c, k);
    const dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy || 1e-9;
    pool(this, Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1), r, c, k, (px, py) => {
      const u = Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / L2));
      return Math.hypot(x0 + dx * u - px, y0 + dy * u - py);
    });
  }

  /**
   * A clean 1 px circle on the ground, radius r around the world point at. c and a may be functions of the ground angle;
   * keep(angle) picks a part: Math.sin(angle) < 0 is the far half.
   */
  hoop(r, c, a = 1, { at = ZERO, keep } = {}) {
    if (r < 1) return;
    const [ox, oy] = this.spot(...at), ry = r * cam.depth, L = Math.hypot(r, ry), x0 = (r * r) / L, y0 = (ry * ry) / L, done = new Set();
    const plot = (x, y, sx, sy) => {
      const g = Math.atan2(y / cam.depth, x), id = sy * 65536 + sx;
      if (done.has(id) || (keep && !keep(g))) return;
      done.add(id);
      this.put(sx, sy, call(c, g), call(a, g));
    };
    // one pixel a column where the curve lies flat, one a row where it stands steep; in each quarter the two runs meet
    // on a diagonal, and where rounding leaves them apart the column run goes one further
    const column = (sx, q) => { const x = sx + 0.5 - ox, y = q * ry * Math.sqrt(Math.max(0, 1 - (x * x) / (r * r))); return [x, y, sx, Math.floor(oy + y)]; };
    const row = (sy, q) => { const y = sy + 0.5 - oy, x = q * r * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry))); return [x, y, Math.floor(ox + x), sy]; };
    const cols = [Math.ceil(ox - x0 - 0.5), Math.floor(ox + x0 - 0.5)], rows = [Math.ceil(oy - y0 - 0.5), Math.floor(oy + y0 - 0.5)];
    for (const q of [-1, 1]) {
      for (let sx = cols[0]; sx <= cols[1]; sx++) plot(...column(sx, q));
      for (let sy = rows[0]; sy <= rows[1]; sy++) plot(...row(sy, q));
    }
    for (const i of [0, 1])
      for (const j of [0, 1]) {
        const [, , ax, ay] = column(cols[i], j * 2 - 1), [, , bx, by] = row(rows[j], i * 2 - 1);
        if (Math.abs(ax - bx) > 1 || Math.abs(ay - by) > 1) plot(...column(cols[i] + i * 2 - 1, j * 2 - 1));
      }
  }
}

const painters = new WeakMap();
/** The painter of world planes for a frame (one per frame, reused). */
export function isoPainterFor(frame) {
  let p = painters.get(frame);
  if (!p) painters.set(frame, (p = new IsoPainter(frame)));
  return p.reset();
}

// ---- live effects
/** What an effect on the ground draws, bottom to top. The body goes between "back" and "front". */
export const LAYERS = ["ground", "back", "front", "over"];

/**
 * createFx for the cameras above; createFx(effect, { view: "topdown", dir }) or { view: "iso", dir } comes here. draw(frame, layer)
 * draws one of LAYERS, or "light", the glow that belongs to no layer, or everything. The effect is a module with `meta`, `iso` and
 * create(o, view): see docs/WILDGRAVE_VIEW.md. draw(frame, layer, lamps) also notes the round glows in a list: see IsoPainter.
 */
export function createIsoFx(createFx, mod, { view: seen, dir, ...o }) {
  if (!mod.iso) throw new Error(`${mod.meta?.name ?? "this effect"} has no version for the ground: see docs/WILDGRAVE_VIEW.md`);
  if (o.flip || o.angle) throw new Error("on the ground every direction is drawn: pass dir, not flip or angle");
  const view = through(seen, () => viewOf(dir));
  let impl, want, list;
  const fx = through(seen, () => createFx({
    meta: mod.meta,
    create(opts) {
      impl = mod.create(opts, view);
      return {
        update: impl.update && ((dt, op) => impl.update(dt, op)),
        draw(p, t, op) {
          for (const layer of want ? [want] : [...LAYERS, "light"]) {
            if (!impl[layer]) continue;
            const q = isoPainterFor(p.frame).begin(p.tx, p.ty, view);
            q.fade = p.fade; q.lightK = p.lightK; q.layer = layer; q.soft = !!mod.iso.soft; q.lamps = list ?? null; q.ink = fx.options.ink ? hex(fx.options.ink) : null;
            impl[layer](q, t, op);
          }
        },
      };
    },
  }, o));
  const { draw, update } = fx;
  fx.view = view;
  fx.update = (dt) => through(seen, () => update(dt));
  fx.draw = (frame, layer, lamps) => {
    if (layer && layer !== "light" && !LAYERS.includes(layer)) throw new Error(`unknown layer "${layer}": use ${LAYERS.join(", ")} or light`);
    want = layer; list = lamps;
    through(seen, () => draw(frame, "front"));
  };
  return fx;
}

/**
 * A side-view effect used as it is, dots untouched: plane "stand" for what looks the same from everywhere, "aim" or
 * "along" to turn one that faces right. Its floor stays a side view's, so it only suits effects without one.
 */
export function fromSide(mod, plane = "stand") {
  if (!["stand", "aim", "along"].includes(plane)) throw new Error(`a side view can stand, aim or go along, not "${plane}"`);
  const { size: [w, h], origin: [x, y] } = mod.meta;
  const R = Math.ceil(Math.hypot(Math.max(x, w - x), Math.max(y, h - y)));
  return {
    meta: mod.meta,
    iso: plane === "stand" ? { size: [w, h], origin: [x, y] } : { size: [R * 2, R * 2], origin: [R, R] },
    create(o) {
      const impl = mod.create ? mod.create(o) : mod;
      const on = (fn) => fn && ((p, t, op) => fn.call(impl, p[plane](), t, op));
      return { update: impl.update && ((dt, op) => impl.update(dt, op)), back: on(impl.drawBack), front: on(impl.draw) };
    },
  };
}

// ---- simulated particles over the ground
// Each one flies in its own upright plane, along the ground direction it was thrown in. In that plane the side view's
// simulation holds as it is: x is the way along the ground, y the height, and the floor is at 0.
const HERE = { a: 0, b: 0, c: 1, s: 0 };
function planeOf([a, b, h = 0], [va, vb, vh = 0], g) {
  const speed = Math.hypot(va, vb);
  return { plane: { a, b, c: speed ? va / speed : 1, s: speed ? vb / speed : 0 }, x: 0, y: (-h * cam.rise) / g, vx: speed / g, vy: (-vh * cam.rise) / g };
}
function shown(q, g) {
  const { a, b, c, s } = q.plane, depth = b + q.x * g * s;
  return { ...q, depth, x: a + q.x * g * c, y: depth * cam.depth + q.y * g, vx: q.vx * g * c, vy: (q.vx * s * cam.depth + q.vy) * g };
}
const side = (list, g, layer) =>
  list.map((q) => shown(q, g)).filter((q) => !layer || (q.depth < 0 ? "back" : "front") === layer).sort((p, q) => p.depth - q.depth);

/**
 * Particles thrown over the ground. toss(kind, at, velocity, life, color, size, delay, flag): at and velocity are world
 * [a, b, h], in pixels and pixels a second. opts are those of Particles, without ground, plus gravity: how many times
 * heavier than on the side view. A scene drawn twice as big needs 2 to keep its timing. onLand(a, b) gets a ground point.
 * draw(p, "back") draws those beyond the pivot, "front" the rest; both expect the painter standing at the pivot.
 */
export class GroundParticles extends Particles {
  constructor({ gravity = 1, onLand, ...opts } = {}) {
    super({ ...opts, ground: () => 0 });
    this.g = gravity;
    this.plane = HERE;
    if (onLand) this.onLand = (x) => onLand(this.plane.a + x * this.g * this.plane.c, this.plane.b + x * this.g * this.plane.s);
  }
  spawn(...args) {
    super.spawn(...args);
    this.list[this.list.length - 1].plane = this.plane;
  }
  toss(kind, at, velocity, life, color, size, delay, flag) {
    const q = planeOf(at, velocity, this.g);
    this.plane = q.plane;
    this.spawn(kind, q.x, q.y, q.vx, q.vy, life, color, size, delay, flag);
    this.plane = HERE;
  }
  update(dt) {
    // one at a time, so that what a particle leaves behind (smoke, flames) stays in its plane
    const all = this.list, t = this.t, next = [];
    for (const q of all) {
      this.list = [q]; this.t = t; this.plane = q.plane;
      super.update(dt);
      next.push(...this.list);
    }
    this.list = next; this.t = t + dt; this.plane = HERE;
  }
  draw(p, layer) {
    const all = this.list;
    this.list = side(all, this.g, layer);
    super.draw(p);
    this.list = all;
  }
}

/** Debris over the ground: toss({ at, velocity, ... }) with world [a, b, h], the rest as Bits.add. Drawn like GroundParticles. */
export class GroundBits extends Bits {
  constructor({ gravity = 1 } = {}) {
    super({ ground: () => 0 });
    this.g = gravity;
  }
  toss({ at, velocity = ZERO, ...b }) {
    this.add({ ...b, ...planeOf(at, velocity, this.g) });
  }
  draw(p, layer) {
    const all = this.list;
    this.list = side(all, this.g, layer);
    super.draw(p);
    this.list = all;
  }
}
