// A scene of Wildgrave's, to look at effects where they will be used: the game's grass seen from above, its square cells and the
// confirmed heroes. Effects drawn for the quarter view stand on the trial scene the game had then, taken from its history.
// Only reads from the Wildgrave repository (WILDGRAVE_DIR, or the folder next to this one). Nothing of it is copied into git.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, existsSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { join } from "node:path";
import { camera, through, cells, project, viewOf, smooth, FACINGS } from "../../src/core/index.js";
import { ROOT, canvas } from "./fxlib.mjs";
import { DAYLIGHT } from "./isolib.mjs";
import { lay as layLight } from "./light.mjs";
import { oklab } from "./oklab.mjs";

export const WILDGRAVE = process.env.WILDGRAVE_DIR ?? join(ROOT, "..", "wildgrave");
// what draws the heroes, and what it has drawn: it was in quarter_view, beside the trial scene, until that was taken away
const TRIAL = "tools/quarter_view", DRAWN = existsSync(join(WILDGRAVE, "tools", "heroes")) ? "tools/heroes" : TRIAL, ART = join(WILDGRAVE, DRAWN, "art"), TERRAIN = join(WILDGRAVE, "assets", "art", "terrain");
// once the game uses a hero, its sheet and its weapon move from there to the game's own art
const DRAWINGS = [ART, join(WILDGRAVE, "assets", "art", "units"), join(WILDGRAVE, "assets", "art", "weapons")];
const drawing = (name) => DRAWINGS.map((d) => join(d, name)).find((f) => existsSync(f));
export const hasWildgrave = () => !!drawing("knight.png");

/** A file of Wildgrave's that may be gone by now: as it is, or as it last was in its history; null if it isn't there either. */
function was(path) {
  if (existsSync(join(WILDGRAVE, path))) return readFileSync(join(WILDGRAVE, path));
  const git = (...a) => execFileSync("git", ["-C", WILDGRAVE, ...a], { maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] });
  try {
    const last = String(git("rev-list", "-1", "HEAD", "--", path)).trim(); // it changed the file, or took it away
    if (!last) return null;
    try { return git("show", `${last}:${path}`); } catch { return git("show", `${last}^:${path}`); }
  } catch { return null; }
}
/** Read an 8-bit RGB or RGBA PNG: { w, h, data }, always with alpha. */
export function decodePNG(buf) {
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  const n = { 2: 3, 6: 4 }[buf[25]];
  if (buf[24] !== 8 || !n || buf[28] !== 0) throw new Error("only plain 8-bit RGB and RGBA PNGs are read");
  const parts = [];
  for (let i = 8; i < buf.length; ) {
    const len = buf.readUInt32BE(i);
    if (buf.toString("ascii", i + 4, i + 8) === "IDAT") parts.push(buf.subarray(i + 8, i + 8 + len));
    i += len + 12;
  }
  const raw = inflateSync(Buffer.concat(parts)), stride = w * n, data = new Uint8ClampedArray(stride * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], row = y * (stride + 1) + 1, o = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= n ? data[o + x - n] : 0, b = y ? data[o + x - stride] : 0, c = x >= n && y ? data[o + x - stride - n] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const guess = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f];
      data[o + x] = (raw[row + x] + guess) & 255;
    }
  }
  if (n === 4) return { w, h, data };
  const out = new Uint8ClampedArray(w * h * 4).fill(255);
  for (let i = 0, j = 0; i < out.length; i += 4, j += 3) (out[i] = data[j]), (out[i + 1] = data[j + 1]), (out[i + 2] = data[j + 2]);
  return { w, h, data: out };
}
const png = (name) => decodePNG(readFileSync(drawing(name)));
function part(img, x, y, w, h) {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let j = Math.max(0, -y); j < Math.min(h, img.h - y); j++)
    for (let i = Math.max(0, -x); i < Math.min(w, img.w - x); i++) out.set(img.data.subarray(((y + j) * img.w + x + i) * 4, ((y + j) * img.w + x + i) * 4 + 4), (j * w + i) * 4);
  return out;
}

let floor;
const heroes = {}, WEAPONS = { knight: "sword_plain", ranger: "bow", mage: "staff", cleric: "mace", engineer: "hammer", berserker: "greatsword", lord: "scepter", assassin: "dagger" };
export const HEROES = Object.keys(WEAPONS);
function heroOf(name) {
  if (!WEAPONS[name]) throw new Error(`unknown hero "${name}": use ${Object.keys(WEAPONS).join(", ")}`);
  if (heroes[name]) return heroes[name];
  const sheet = JSON.parse(readFileSync(drawing(`${name}.json`), "utf8")), body = png(`${name}.png`);
  if (sheet.player_color) dress(body);
  return (heroes[name] = { body, weapon: png(`${WEAPONS[name]}.png`), sheet });
}
/** Put the first player's colours where a sheet has only marked their place, as the game does (view/unit_sheet.gd). */
function dress(img) {
  const units = readFileSync(join(WILDGRAVE, "view", "unit_sheet.gd"), "utf8"), colors = (m) => [...(m?.[1] ?? "").matchAll(/#([0-9a-f]{6})/gi)].map((c) => parseInt(c[1], 16));
  const marks = colors(units.match(/const KEY_COLORS[^=]*= \[([^\n]*)\]/)), worn = colors(units.match(/const PLAYER_COLORS[^=]*= \{\s*1: \[([^\n]*)\]/)), d = img.data;
  if (marks.length !== 3 || worn.length !== 3) throw new Error("Wildgrave's players' colours have moved: update tools/lib/wildgrave.mjs");
  for (let i = 0; i < d.length; i += 4) {
    const c = d[i + 3] ? worn[marks.indexOf((d[i] << 16) | (d[i + 1] << 8) | d[i + 2])] : undefined;
    if (c !== undefined) (d[i] = c >> 16), (d[i + 1] = (c >> 8) & 255), (d[i + 2] = c & 255);
  }
}
/**
 * The game's own numbers, read from its source: the side of a cell on the screen, the pitch its heroes are drawn at, the facings a
 * unit's sheet may have and the knight's rows. half: half a tile of the quarter view it had before, if its history still has it.
 */
export function sceneNumbers() {
  const read = (...p) => readFileSync(join(WILDGRAVE, ...p), "utf8"), math = was(`${TRIAL}/quarter_view_math.gd`);
  const cell = read("view", "view_coords.gd").match(/const CELL_PX: int = (\d+)/), scale = read("view", "terrain", "terrain_ground.gdshader").match(/floor\(world \* ([\d.]+)\)/), pitch = read(DRAWN, "hero_body.py").match(/R\.PITCH = np\.deg2rad\(([\d.]+)\)/);
  const half = math ? String(math).match(/const HALF := Vector2\(([\d.]+), ([\d.]+)\)/) : null;
  if (!cell || !scale || !pitch) throw new Error("Wildgrave's projection has moved: update tools/lib/wildgrave.mjs");
  return { cell: cell[1] * scale[1], pitch: +pitch[1], half: half && [+half[1], +half[2]], rows: heroOf("knight").sheet.rows };
}

/** The game's common palette, read from its source: a set of "#rrggbb". */
export function gamePalette() {
  const list = readFileSync(join(WILDGRAVE, "tools", "build_wildgrave_art.py"), "utf8").match(/PALETTE_HEX[^=]*= \[([\s\S]*?)\n\]/);
  const colors = [...(list?.[1] ?? "").matchAll(/"(#[0-9a-f]{6})"/gi)].map((m) => m[1].toLowerCase());
  if (colors.length < 40) throw new Error("Wildgrave's palette has moved: update tools/lib/wildgrave.mjs");
  return new Set(colors);
}

/**
 * The game's rules for colours, read from its documents and its source: what is taken (the red that shows an enemy's reach, and
 * the hues it covers; the white of a hit, and the whitest an effect may get; the players' colours), how many colours an effect
 * may have, and how bright, or else how strong, the 95th hundredth of its pixels must be (OKLab).
 */
export function colorRules() {
  const doc = readFileSync(join(WILDGRAVE, "docs", "production", "ASSET_PIPELINE.md"), "utf8"), units = readFileSync(join(WILDGRAVE, "view", "unit_sheet.gd"), "utf8").match(/const PLAYER_COLORS[^=]*= \{([\s\S]*?)\n\}/);
  const row = (name) => doc.split("\n").find((l) => l.startsWith(`| ${name} |`)) ?? "", colors = (s) => [...s.matchAll(/#[0-9a-f]{6}/gi)].map((m) => m[0].toLowerCase());
  const red = row("적의 예고 빨강"), hue = red.match(/색상각 ([\d.]+)~([\d.]+)°, 진하기 ([\d.]+)/), white = colors(row("피격 흰색")), body = row("스킬 효과의 본체").split("|"), num = (s) => +(s?.match(/[\d.]+/)?.[0] ?? NaN);
  const rules = { enemy: colors(red).reverse(), hue: hue?.slice(1, 3).map(Number), chroma: +hue?.[3], hit: white.slice(0, 1), whitest: white.slice(1), player: colors(units?.[1] ?? "").reverse(), most: num(body[3]), bright: num(body[4]), strong: num(body[5]) };
  if (rules.enemy.length < 2 || !hue || rules.whitest.length < 1 || rules.player.length < 3 || ![rules.most, rules.bright, rules.strong].every((v) => v > 0)) throw new Error("Wildgrave's rules for colours have moved: update tools/lib/wildgrave.mjs");
  return rules;
}
/** The n commonest colours of the game's grass, dark to bright; and how bright its brightest hundredth begins (OKLab, 0 .. 1). */
export function groundColors(n) {
  return groundCount().slice(0, n).map(([c]) => c).sort((a, b) => oklab(a)[0] - oklab(b)[0]);
}
export function groundTop() {
  const list = groundCount().map(([c, k]) => [oklab(c)[0], k]).sort((a, b) => b[0] - a[0]), all = list.reduce((s, [, k]) => s + k, 0);
  let sum = 0;
  return list.find(([, k]) => (sum += k) >= all / 100)[0];
}
function groundCount() {
  const { data } = grass(), n = new Map();
  for (let i = 0; i < data.length; i += 4) { const c = ((data[i] & 0xf8) << 16) | ((data[i + 1] & 0xf8) << 8) | (data[i + 2] & 0xf8); // hardly two pixels are the same: to the nearest 8
    n.set(c, (n.get(c) ?? 0) + 1); }
  return [...n].sort((a, b) => b[1] - a[1]).map(([c, k]) => ["#" + c.toString(16).padStart(6, "0"), k]);
}

// ---- the ground seen from above: the grass of view/terrain/terrain_ground.gdshader, worked out here as the game's graphics card does
const GRASS = { w: 1600, h: 1200, at: [4800, 3300] }; // a piece of a map, in pixels, far from any water, rock or wood
let turf;
function grass() {
  if (turf) return turf;
  // it takes a second: kept next to the logs until the game's pictures or its shader change
  const names = ["grass_a", "grass_b", "grass_dry", "dirt", "noise"], files = names.map((n) => readFileSync(join(TERRAIN, `${n}.png`))), hash = createHash("sha1").update(JSON.stringify(GRASS)).update(String(paint));
  for (const f of [...files, readFileSync(join(WILDGRAVE, "view", "terrain", "terrain_ground.gdshader"))]) hash.update(f);
  const kept = join(ROOT, ".look", "log", `grass-${hash.digest("hex").slice(0, 12)}.raw`), { w, h } = GRASS;
  if (existsSync(kept)) return (turf = { w, h, data: new Uint8ClampedArray(readFileSync(kept)) });
  turf = { w, h, data: paint(w, h, GRASS.at, Object.fromEntries(names.map((n, i) => [n, decodePNG(files[i])]))) };
  mkdirSync(join(ROOT, ".look", "log"), { recursive: true });
  writeFileSync(`${kept}.${process.pid}`, turf.data);
  renameSync(`${kept}.${process.pid}`, kept);
  return turf;
}
function paint(w, h, [left, top], T) {
  const out = new Uint8ClampedArray(w * h * 4).fill(255), N = T.noise, wrap = (v, n) => ((v % n) + n) % n;
  // one channel of the noise, smoothly; u and v run from 0 to 1 over the picture
  const read = (u, v, c) => {
    const x = wrap(u * N.w - 0.5, N.w), y = wrap(v * N.h - 0.5, N.h), i = Math.floor(x), j = Math.floor(y), p = x - i, q = y - j, at = (a, b) => N.data[((b % N.h) * N.w + (a % N.w)) * 4 + c] / 255;
    return (at(i, j) * (1 - p) + at(i + 1, j) * p) * (1 - q) + (at(i, j + 1) * (1 - p) + at(i + 1, j + 1) * p) * q;
  };
  const noise = (x, y, scale, c) => Math.min(1, Math.max(0, (read(x / scale, y / scale, c) + read((y * 0.618) / scale + 0.37, (-x * 0.618) / scale + 0.71, c) - 1) * 0.72 + 0.5));
  const texel = (t, x, y) => ((Math.floor(wrap(y, 512)) * t.w + Math.floor(wrap(x, 512))) * 4);
  for (let j = 0, o = 0; j < h; j++)
    for (let i = 0; i < w; i++, o += 4) {
      const x = left + i + 0.5, y = top + j + 0.5, which = noise(y + 301, x + 47, 2600, 0) + (noise(x, y, 170, 2) - 0.5) * 0.16;
      const [t, at] = which > 0.56 ? [T.grass_b, texel(T.grass_b, x + 173, y + 91)] : which < 0.43 ? [T.grass_a, texel(T.grass_a, 259 - x, y + 401)] : [T.grass_a, texel(T.grass_a, x, y)];
      const bright = 0.76 + 0.48 * (noise(x + 911, y + 13, 3100, 3) * 0.65 + noise(y, x, 1270, 2) * 0.35);
      const c = [0, 1, 2].map((k) => t.data[at + k] * bright), over = (tex, dx, dy, tint, k) => { const s = texel(tex, x + dx, y + dy); for (let q = 0; q < 3; q++) c[q] += (tex.data[s + q] * tint[q] - c[q]) * k; };
      const dry = noise(x + 900, y + 140, 2100, 1) + (noise(x, y, 330, 0) - 0.5) * 0.34;
      if (dry > 0.54) over(T.grass_dry, 77, 203, [0.66, 0.74, 0.6], smooth(0.54, 0.7, dry) * 0.62);
      const lush = noise(x + 1311, y + 577, 1500, 2);
      if (lush > 0.58) [0.8, 0.93, 0.9].forEach((v, q) => (c[q] *= 1 + (v - 1) * smooth(0.58, 0.72, lush)));
      const bare = noise(x + 411, y + 777, 940, 2) + (noise(x, y, 200, 1) - 0.5) * 0.55;
      if (bare > 0.84) over(T.dirt, 19, 301, [0.66, 0.74, 0.68], smooth(0.84, 1.02, bare) * 0.45);
      out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2];
    }
  return out;
}

// the middle of a cell in the open: on the trial scene's ground.png, whose cell (0, 0) has its north corner in the middle of the
// top edge, and on the grass
const CELL = [11.5, 13.5], SQUARE = [16.5, 12.5];
/** A piece of the ground, w x h, with that cell's centre at (x, y), and its grid. */
export function ground(w, h, [x, y], grid = true) {
  const key = [camera().name, w, h, x, y, grid].join(), img = canvas(w, h, [21, 22, 31, 255]);
  if (key !== laid.key) laid = { key, data: lay(w, h, [x, y], grid).data };
  img.data.set(laid.data);
  return img;
}
let laid = {}; // the last one, since a picture is made of many frames on the same ground
const LINE = new Uint8ClampedArray([220, 224, 216, 76]);
function lay(w, h, at, grid) {
  if (camera().name === "iso") return layDiamonds(w, h, at, grid);
  const g = grass(), S = camera().cell, img = canvas(w, h, [21, 22, 31, 255]), [x, y] = at;
  img.paste(part(g, Math.round(SQUARE[0] * S - x), Math.round(SQUARE[1] * S - y), w, h), w, h, 0, 0);
  const on = (v) => ((Math.floor(v + S / 2) % S) + S) % S === 0;
  if (grid) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (on(i - x) || on(j - y)) img.paste(LINE, 1, 1, i, j);
  return img;
}
// the ground the quarter view had: only that view looks at it
function trialGround() {
  const f = was(`${TRIAL}/art/ground.png`);
  if (!f) throw new Error("the ground of the quarter view is gone from Wildgrave: compare with --no-base, in the view the game has now");
  return decodePNG(f);
}
function layDiamonds(w, h, [x, y], grid) {
  const TILE = camera().tile, g = (floor ??= trialGround()), gx = g.w / 2 + ((CELL[0] - CELL[1]) * TILE[0]) / 2, gy = ((CELL[0] + CELL[1]) * TILE[1]) / 2;
  const img = canvas(w, h, [21, 22, 31, 255]);
  img.paste(part(g, gx - x, gy - y, w, h), w, h, 0, 0);
  if (grid) {
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        // the cell coordinates of this pixel; a line where a whole number is crossed
        const sx = (i + 0.5 - x) / TILE[0], sy = (j + 0.5 - y) / TILE[1], near = (v) => Math.abs(v + 0.5 - Math.round(v + 0.5)) < 0.5 / TILE[1];
        if (near(sx + sy) || near(sy - sx)) img.paste(LINE, 1, 1, i, j);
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
  const { dark, inner, radius } = nightRules(), r = cells(radius), d = img.data, { depth } = camera();
  for (let j = 0, i = 0; j < img.h; j++)
    for (let k = 0; k < img.w; k++, i += 4) {
      const lit = 1 - smooth(r * inner, r, Math.hypot(k + 0.5 - x, (j + 0.5 - y) / depth));
      for (let c = 0; c < 3; c++) d[i + c] *= dark[c] + (1 - dark[c]) * lit;
    }
}
/** Put one frame of a rendered effect round a hero: floor art and what's behind, the body, what's in front. run: how far both have moved, in the world;
 * the view goes with them, as the game's does.
 * target: a hero to stand where the effect is, facing the first one. night: the world [a, b] of a hero's light from the feet, to see it at night:
 * as in the game, the dark covers the ground, what lies on it and the bodies, but not what is drawn over them. The effect's light is added last. */
export const onScene = (r, ...rest) => through(r.view ?? "iso", () => scene(r, ...rest)); // older versions only knew the quarter view
function scene(r, dir, i, { w, h, foot, facing, at = [0, 0, 0], run = [0, 0, 0], grid = true, body = true, pose, target, night: lamp } = {}) {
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
  layLight(img, r.light, dir, i, x + r.pivot[0], y + r.pivot[1], lamp ? 1 : DAYLIGHT);
  return img;
}
