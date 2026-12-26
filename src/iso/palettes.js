// A palette for every class and element of Wildgrave, instead of the game's common 46 colours (docs/WILDGRAVE_VIEW.md,
// "직업·속성 팔레트"). An effect names its own as iso.palette and the ramps it uses as options; here every ramp gets its colours.
// Without a palette an effect keeps the colours it is written in. `node tools/iso.mjs palettes` shows them, `verify` checks them.
//
// ink: the dark edge. main: what the effect is made of, five steps. second: what stands out against it, or goes with it.
// stuff: smoke, dust, earth, stone. metal: iron and steel, where second isn't. Shadows shift their hue, they aren't just darker.

import { hex, luma } from "../core/index.js";

export const PALETTES = {
  // silver and pale blue, never the very blue of a player's colour
  knight: { ink: "#12162d", main: ["#364065", "#5d7295", "#8ea8c0", "#bdd6e0", "#dddfd7"], second: ["#d4771a", "#f4be47", "#f9eba5"], stuff: ["#3f3b46", "#6f5f5a", "#98897d"] },
  // leaf green, brighter and stronger than any grass; wood and steel for arrows and traps
  ranger: { ink: "#011d1f", main: ["#0e4b3c", "#21834f", "#5fbf49", "#bde65d", "#edf2a7"], stuff: ["#4a2c27", "#8d5b3c", "#c39559"], metal: ["#55666f", "#97a8aa", "#dbded4"] },
  // violet: runes, and magic of no element. Its fire and its ice are palettes of their own: fire, frost
  mage: { ink: "#12122e", main: ["#3c3189", "#7246cf", "#af73ec", "#deabf0", "#f2d5f2"], second: ["#da720d", "#f6bd48", "#faeaa4"], stuff: ["#322f48", "#5b536b", "#8e8095"] },
  // gold and a pearly white, not the white of a hit
  cleric: { ink: "#2d1626", main: ["#91593d", "#d8a354", "#f3d485", "#efe0a7", "#e8e2c2"], second: ["#7f6d83", "#bca2b0", "#e9d2c6"], stuff: ["#4a373f", "#765c57", "#a28a77"] },
  // powder flash, black smoke and iron
  engineer: { ink: "#181322", main: ["#714229", "#ba6818", "#ed990e", "#ffcf50", "#faeda6"], metal: ["#393d48", "#616a76", "#8e9aa4", "#c8d3d4"], stuff: ["#2d262f", "#583a32", "#8d6046", "#b88b60"] },
  // blood, a colder red than the enemy's; a shape on the ground that shows a reach is bone (REACH, below)
  berserker: { ink: "#260e21", main: ["#5a1938", "#9c1c4c", "#de3464", "#f9919f", "#f9d5c6"], second: ["#907b71", "#c8b3a1", "#e5dac1"], stuff: ["#3d2c3b", "#6c4b4f", "#9b776a"] },
  // coins and beacons, a deeper gold than the cleric's; the banner's wine
  lord: { ink: "#291022", main: ["#6b412e", "#b8692c", "#efa30f", "#fbd452", "#f9eba5"], second: ["#591a3c", "#8d325c", "#c06580"], stuff: ["#3c3442", "#735d59", "#a58d7a"] },
  // shadow: a deep violet, duller than the mage's; the sheen of a raven's feather
  assassin: { ink: "#120e22", main: ["#322762", "#5f41a2", "#966dd2", "#c8aee0", "#e4d7ea"], second: ["#2f6770", "#55a1a0", "#a4d7cc"], stuff: ["#231f2f", "#3a3545", "#5a5162"] },
  fire: { ink: "#2c0d23", main: ["#63303d", "#cc5f01", "#f69815", "#ffd24b", "#fbefa4"], metal: ["#3f3b46", "#697281", "#a5b4bb"], stuff: ["#2e2531", "#51424f", "#8a6554", "#b98e6c"] },
  // cold blue, never the very blue of a player's colour
  frost: { ink: "#0c142d", main: ["#14456d", "#0077ac", "#3bb3de", "#8ce0f1", "#b3f2f2"], second: ["#7d78b0", "#b3b3da", "#d8dceb"], stuff: ["#343d50", "#586b7c", "#8ba3ad"] },
};

// a shape on the ground that shows a reach takes this ramp instead of main, where main could be taken for an enemy's warning.
// An effect shows one when it has a radius among its options
const REACH = { berserker: "second" };

// which ramp an option takes, by its name; all others take main, unless the effect says otherwise (iso.ramps). A palette without that ramp gives its next best one
const ROLE = {
  sparks: ["second", "main"], mist: ["second", "main"], shards: ["metal", "second", "stuff"], glint: ["second", "metal", "main"],
  iron: ["metal", "stuff"], steel: ["metal", "stuff"], wood: ["stuff"], earth: ["stuff"], stone: ["stuff"], dust: ["stuff"], haze: ["stuff"], coal: ["stuff"], smoke: ["stuff"], ash: ["stuff"], soot: ["stuff"],
};
const isColor = (v) => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);

/** All the colours of a palette, dark edge first. */
export const colorsOf = (name) => [...new Set(Object.values(paletteOf(name)).flat())];
export function paletteOf(name) {
  if (!Object.hasOwn(PALETTES, name)) throw new Error(`unknown palette "${name}": use ${Object.keys(PALETTES).join(", ")}`);
  return PALETTES[name];
}
/**
 * The options that draw an effect in a palette: every ramp and every single colour of its own options, in the palette's
 * colours. A ramp of the same length is taken as it is; otherwise each step gets the colour nearest in brightness, so that
 * the shading stays what it was.
 */
export function paletteOptions(name, { meta, iso }) {
  const pal = paletteOf(name), main = (meta.options?.radius && REACH[name]) || "main", out = { ink: pal.ink };
  for (const [key, own] of Object.entries(meta.options ?? {})) {
    const ramp = pal[[iso?.ramps?.[key], ...(ROLE[key] ?? [main]), main].find((r) => pal[r])], all = [pal.ink, ...ramp];
    const near = (c) => all.reduce((best, d) => (Math.abs(luma(hex(d)) - luma(hex(c))) < Math.abs(luma(hex(best)) - luma(hex(c))) ? d : best));
    if (Array.isArray(own) && own.length && own.every(isColor)) out[key] = own.length === ramp.length ? ramp : own.map(near);
    else if (isColor(own)) out[key] = near(own);
  }
  return out;
}
