// Wildgrave's trial scene, to look at effects where they will be used: the ground, its grid and the confirmed knight.
// Only reads from the Wildgrave repository (WILDGRAVE_DIR, or the folder next to this one). Nothing of it is copied here.

import { readFileSync, existsSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { join } from "node:path";
import { TILE, cells, project, viewOf, smooth, FACINGS } from "../../src/core/index.js";
import { ROOT, canvas } from "./fxlib.mjs";

export const WILDGRAVE = process.env.WILDGRAVE_DIR ?? join(ROOT, "..", "wildgrave");
const TRIAL = join(WILDGRAVE, "tools", "quarter_view"), ART = join(TRIAL, "art");
export const hasWildgrave = () => existsSync(join(ART, "knight.png"));

/** Read an 8-bit RGBA PNG: { w, h, data }. */
export function decodePNG(buf) {
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  if (buf[24] !== 8 || buf[25] !== 6 || buf[28] !== 0) throw new Error("only plain 8-bit RGBA PNGs are read");
  const parts = [];
  for (let i = 8; i < buf.length; ) {
    const len = buf.readUInt32BE(i);
    if (buf.toString("ascii", i + 4, i + 8) === "IDAT") parts.push(buf.subarray(i + 8, i + 8 + len));
    i += len + 12;
  }
  const raw = inflateSync(Buffer.concat(parts)), stride = w * 4, data = new Uint8ClampedArray(stride * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], row = y * (stride + 1) + 1, o = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= 4 ? data[o + x - 4] : 0, b = y ? data[o + x - stride] : 0, c = x >= 4 && y ? data[o + x - stride - 4] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const guess = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f];
      data[o + x] = (raw[row + x] + guess) & 255;
    }
  }
  return { w, h, data };
}
const png = (name) => decodePNG(readFileSync(join(ART, name)));
function part(img, x, y, w, h) {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let j = Math.max(0, -y); j < Math.min(h, img.h - y); j++)
    for (let i = Math.max(0, -x); i < Math.min(w, img.w - x); i++) out.set(img.data.subarray(((y + j) * img.w + x + i) * 4, ((y + j) * img.w + x + i) * 4 + 4), (j * w + i) * 4);
  return out;
}

let floor;
const heroes = {}, WEAPONS = { knight: "sword_plain", ranger: "bow", mage: "staff", cleric: "mace", engineer: "hammer", berserker: "greatsword", lord: "scepter", assassin: "dagger" };
function heroOf(name) {
  if (!WEAPONS[name]) throw new Error(`unknown hero "${name}": use ${Object.keys(WEAPONS).join(", ")}`);
  return (heroes[name] ??= { body: png(`${name}.png`), weapon: png(`${WEAPONS[name]}.png`), sheet: JSON.parse(readFileSync(join(ART, `${name}.json`), "utf8")) });
}
/** The scene's own numbers, read from its source: half a tile, the camera's pitch, the facings and the knight's rows. */
export function sceneNumbers() {
  const math = readFileSync(join(TRIAL, "quarter_view_math.gd"), "utf8"), body = readFileSync(join(TRIAL, "hero_body.py"), "utf8");
  const half = math.match(/const HALF := Vector2\(([\d.]+), ([\d.]+)\)/), facings = math.match(/const FACINGS[^=]*= \[([^\]]*)\]/), pitch = body.match(/R\.PITCH = np\.deg2rad\(([\d.]+)\)/);
  if (!half || !facings || !pitch) throw new Error("Wildgrave's projection has moved: update tools/lib/wildgrave.mjs");
  return { half: [+half[1], +half[2]], pitch: +pitch[1], facings: [...facings[1].matchAll(/&"(\w+)"/g)].map((m) => m[1]), rows: heroOf("knight").sheet.rows };
}

/** The game's common palette, read from its source: a set of "#rrggbb". */
export function gamePalette() {
  const list = readFileSync(join(WILDGRAVE, "tools", "build_wildgrave_art.py"), "utf8").match(/PALETTE_HEX[^=]*= \[([\s\S]*?)\n\]/);
  const colors = [...(list?.[1] ?? "").matchAll(/"(#[0-9a-f]{6})"/gi)].map((m) => m[1].toLowerCase());
  if (colors.length < 40) throw new Error("Wildgrave's palette has moved: update tools/lib/wildgrave.mjs");
  return new Set(colors);
}

// the middle of a cell in the open, on ground.png: its cell (0, 0) has its north corner in the middle of the top edge
const CELL = [11.5, 13.5];
/** A piece of the trial ground, w x h, with that cell's centre at (x, y), and its grid. */
export function ground(w, h, [x, y], grid = true) {
  const key = [w, h, x, y, grid].join(), img = canvas(w, h, [21, 22, 31, 255]);
  if (key !== laid.key) laid = { key, data: lay(w, h, [x, y], grid).data };
  img.data.set(laid.data);
  return img;
}
let laid = {}; // the last one, since a picture is made of many frames on the same ground
function lay(w, h, [x, y], grid) {
  const g = (floor ??= png("ground.png")), gx = g.w / 2 + ((CELL[0] - CELL[1]) * TILE[0]) / 2, gy = ((CELL[0] + CELL[1]) * TILE[1]) / 2;
  const img = canvas(w, h, [21, 22, 31, 255]);
  img.paste(part(g, gx - x, gy - y, w, h), w, h, 0, 0);
  if (grid) {
    const line = new Uint8ClampedArray([220, 224, 216, 76]);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        // the cell coordinates of this pixel; a line where a whole number is crossed
        const sx = (i + 0.5 - x) / TILE[0], sy = (j + 0.5 - y) / TILE[1], near = (v) => Math.abs(v + 0.5 - Math.round(v + 0.5)) < 0.5 / TILE[1];
        if (near(sx + sy) || near(sy - sx)) img.paste(line, 1, 1, i, j);
      }
  }
  return img;
}
/** The facing whose ground direction is nearest to a view's. */
export function facingOf(view) {
  const gap = (f) => Math.abs(Math.atan2(Math.sin(viewOf(f).theta - view.theta), Math.cos(viewOf(f).theta - view.theta)));
  return FACINGS.reduce((best, f) => (gap(f) < gap(best) - 1e-9 ? f : best));
}
/** Draw a hero, the knight unless told otherwise, with the feet at (x, y): the shadow, the body and the weapon, in the scene's order. */
export function drawHero(img, [x, y], facing = "down", { hero = "knight", action = "idle", frame = 0 } = {}) {
  const { body, weapon, sheet } = heroOf(hero), W = sheet.frame_w, H = sheet.frame_h, row = sheet.rows.indexOf(facing), col = sheet.actions[action].first - 1 + frame;
  const hand = sheet.hand[facing][col], S = weapon.h, ox = x - sheet.pivot.x, oy = y - sheet.pivot.y, dark = new Uint8ClampedArray([12, 16, 32, 96]);
  for (let j = -8; j < 8; j++) for (let i = -16; i < 16; i++) if (((i + 0.5) / 16) ** 2 + ((j + 0.5) / 8) ** 2 <= 1) img.paste(dark, 1, 1, x + i, y + j);
  const blade = () => img.paste(part(weapon, hand.angle * S, 0, S, S), S, S, ox + hand.x - S / 2, oy + hand.y - S / 2);
  if (!hand.front) blade();
  img.paste(part(body, col * W, row * H, W, H), W, H, ox, oy);
  if (hand.front) blade();
}
let night;
/** The game's night, read from its source: what the dark multiplies by, how much of a light is whole, and a hero's light in cells. */
function nightRules() {
  if (night) return night;
  const view = readFileSync(join(WILDGRAVE, "view", "night_view.gd"), "utf8"), lights = readFileSync(join(WILDGRAVE, "view", "night_lights.gd"), "utf8");
  const dark = view.match(/const COLOR_NIGHT[^=]*= Vector3\(([\d.]+), ([\d.]+), ([\d.]+)\)/), inner = view.match(/const LIGHT_INNER_RATIO[^=]*= ([\d.]+)/), radius = lights.match(/const COMMANDER_RADIUS_CELLS[^=]*= ([\d.]+)/);
  if (!dark || !inner || !radius) throw new Error("Wildgrave's night has moved: update tools/lib/wildgrave.mjs");
  return (night = { dark: dark.slice(1).map(Number), inner: +inner[1], radius: +radius[1] });
}
/** Darken a picture as the game's night does, but for a hero's light on the ground at (x, y). */
function darken(img, [x, y]) {
  const { dark, inner, radius } = nightRules(), r = cells(radius), d = img.data;
  for (let j = 0, i = 0; j < img.h; j++)
    for (let k = 0; k < img.w; k++, i += 4) {
      const lit = 1 - smooth(r * inner, r, Math.hypot(k + 0.5 - x, ((j + 0.5 - y) * TILE[0]) / TILE[1]));
      for (let c = 0; c < 3; c++) d[i + c] *= dark[c] + (1 - dark[c]) * lit;
    }
}
/** How much of an effect's light shows by day; at night all of it does. A proposal: the game can turn it with its clock. */
export const DAYLIGHT = 0.65;
/** Lay a frame of light over a picture as additive blending does: its colour times its alpha on top of what is there. */
function addLight(img, f, w, h, x, y, k) {
  for (let j = Math.max(0, -y); j < Math.min(h, img.h - y); j++)
    for (let i = Math.max(0, -x); i < Math.min(w, img.w - x); i++) {
      const s = (j * w + i) * 4, d = ((y + j) * img.w + x + i) * 4, a = (f[s + 3] / 255) * k;
      if (a) for (let c = 0; c < 3; c++) img.data[d + c] += f[s + c] * a;
    }
}
/** Put one frame of a rendered effect round a hero: floor art and what's behind, the body, what's in front. run: how far both have moved, in the world;
 * the view goes with them, as the game's does.
 * target: a hero to stand where the effect is, facing the first one. night: the world [a, b] of a hero's light from the feet, to see it at night:
 * as in the game, the dark covers the ground, what lies on it and the bodies, but not what is drawn over them. The effect's light is added last. */
export function onScene(r, dir, i, { w, h, foot, facing, at = [0, 0, 0], run = [0, 0, 0], grid = true, body = true, pose, target, night: lamp } = {}) {
  const [ax, ay] = project(...at), [rx, ry] = project(...run).map(Math.round), img = ground(w, h, [foot[0] - rx, foot[1] - ry], grid), x = Math.round(foot[0] + ax) - r.pivot[0], y = Math.round(foot[1] + ay) - r.pivot[1];
  const put = (l) => r.frames[l] && img.paste(r.frames[l][dir][i], r.w, r.h, x, y);
  const away = at[1] < -1e-6, near = at[1] > 1e-6; // the whole effect stands behind the body, or before it
  const hit = () => target && drawHero(img, [Math.round(foot[0] + ax), Math.round(foot[1] + ay)], facingOf({ theta: viewOf(dir).theta + Math.PI }), { hero: target });
  put("ground");
  if (away) hit();
  if (!near) put("back");
  if (away) (put("front"), put("over"), put("all"));
  if (body) drawHero(img, foot, facing ?? (dir === "omni" ? "down" : facingOf(viewOf(dir))), pose);
  if (near) put("back");
  if (!away) hit();
  if (lamp) darken(img, project(...lamp).map((v, k) => foot[k] + v));
  if (!away) (put("front"), put("over"), put("all"));
  if (r.light) addLight(img, r.light.frames[dir][i], r.light.w, r.light.h, x + r.pivot[0] - r.light.pivot[0], y + r.pivot[1] - r.light.pivot[1], lamp ? 1 : DAYLIGHT);
  return img;
}
