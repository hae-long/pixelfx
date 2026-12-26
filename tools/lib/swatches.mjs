// `node tools/iso.mjs palettes`: the colours of every palette in src/iso/palettes.js, with a taste of each on Wildgrave's trial
// scene by day and at night. The taste only shows how the colours look on the ground; the effect isn't adopted in them.

import { join } from "node:path";
import { viewOf } from "../../src/core/index.js";
import { PALETTES, colorsOf } from "../../src/iso/palettes.js";
import { ROOT, canvas, upscale, save } from "./fxlib.mjs";
import { loadIso, renderIso } from "./isolib.mjs";
import { oklab } from "./oklab.mjs";
import { onScene, hasWildgrave, colorRules, groundColors } from "./wildgrave.mjs";

// what to taste a palette with: an effect of its class where there is one, who stands there, and options
const TASTE = {
  knight: ["melee/sword-slash"], ranger: ["projectiles/arrow", "ranger"], mage: ["arcane/rune-circle", "mage", { radius: 1.6 }], cleric: ["holy/heal", "cleric"], engineer: ["explosions/small-explosion", "engineer"],
  berserker: ["melee/sword-slash", "berserker"], lord: ["fire/brazier", "lord"], assassin: ["melee/sword-slash", "assassin"], fire: ["status/burning"], frost: ["ice/frost-nova"],
};
const BACK = [17, 18, 26, 255], PALE = [154, 158, 176], CHIP = [84, 34], LABEL = 76, LINE = CHIP[1] + 34, W = 210, H = 176;

const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
/** A row of colours, each with its name and its brightness (0 black .. 100 white). */
function chips(img, x, y, label, list) {
  img.text(label.toUpperCase(), x, y + 12, 2);
  list.forEach((c, i) => {
    const at = x + LABEL + i * CHIP[0];
    img.rect(at, y, CHIP[0] - 4, CHIP[1], [...rgb(c), 255]);
    img.text(c.toUpperCase(), at, y + CHIP[1] + 4, 2);
    img.text(`L ${Math.round(oklab(c)[0] * 100)}`, at, y + CHIP[1] + 17, 2, PALE);
  });
}
async function taste(name) {
  const [id, hero, options] = TASTE[name] ?? ["impacts/hit-spark"], fx = await loadIso(id), r = renderIso(fx, { palette: name, options }), { show = {} } = fx.mod.iso;
  const dir = r.dirs.includes("right") ? "right" : r.dirs[0], step = Math.min(r.index.length - 1, Math.round((show.t ?? 1 / 6) * 12)), pose = { hero: hero ?? show.hero, ...(hero ? {} : show.pose?.(step / 12)) };
  if (hero && show.pose) pose.action = undefined;
  // the effect in the middle, whether it sits on the hero or flies ahead
  const at = viewOf(dir).at(...(show.at ?? [0, 0, 0])), foot = [Math.round(W / 2 - at[0] / 2), H - 48];
  return [undefined, [0, 0]].map((night) => onScene(r, dir, r.index[step], { w: W, h: H, foot, at, pose: Object.fromEntries(Object.entries(pose).filter(([, v]) => v !== undefined)), target: hero ? undefined : show.target, night }).data);
}
function card(name, shots, zoom) {
  const rows = Object.entries(PALETTES[name]).map(([k, v]) => [k, [v].flat()]), wide = LABEL + 5 * CHIP[0], w = wide + 2 * (W * zoom + 8) + 16, h = Math.max(40 + rows.length * LINE, 48 + H * zoom) + 8, img = canvas(w, h, BACK);
  img.text(`${name.toUpperCase()}  ${colorsOf(name).length} COLOURS`, 8, 10, 3, [247, 197, 59]);
  rows.forEach(([k, list], i) => chips(img, 8, 38 + i * LINE, k, list));
  shots.forEach((data, i) => {
    const x = wide + 12 + i * (W * zoom + 8);
    img.text(i ? "NIGHT" : "DAY", x, 22, 2);
    img.paste(upscale(data, W, H, zoom), W * zoom, H * zoom, x, 38);
  });
  return img;
}

export async function swatches({ out = join(ROOT, ".look", "palettes") } = {}) {
  if (!hasWildgrave()) throw new Error("the trial scene is missing: set WILDGRAVE_DIR to the Wildgrave repository");
  const names = Object.keys(PALETTES), shots = await Promise.all(names.map(taste)), small = names.map((n, i) => card(n, shots[i], 1)), made = [];
  names.forEach((n, i) => made.push(save(join(out, `${n}.png`), card(n, shots[i], 2).png())));
  // all on one picture, under the colours they must not be mistaken for
  const cw = Math.max(...small.map((c) => c.w)), top = 30 + 3 * LINE, lines = Math.ceil(small.length / 2), tall = Array.from({ length: lines }, (_, i) => Math.max(...small.slice(i * 2, i * 2 + 2).map((c) => c.h)));
  const img = canvas(cw * 2 + 8, top + tall.reduce((a, b) => a + b + 8, 0), BACK), taken = colorRules();
  img.text("NOT TO BE MISTAKEN FOR", 8, 8, 2, PALE);
  chips(img, 8, 28, "ground", groundColors(8));
  chips(img, 8, 28 + LINE, "enemy", taken.enemy);
  chips(img, 8 + LABEL + 4.5 * CHIP[0], 28 + LINE, "hit", taken.hit);
  chips(img, 8, 28 + 2 * LINE, "player 1", taken.player);
  small.forEach((c, i) => img.paste(c.data, c.w, c.h, (i % 2) * (cw + 8), top + tall.slice(0, i >> 1).reduce((a, b) => a + b + 8, 0)));
  made.unshift(save(join(out, "swatches.png"), img.png()));
  console.log(`${names.length} palettes\n  ${made.join("\n  ")}`);
  return 0;
}
