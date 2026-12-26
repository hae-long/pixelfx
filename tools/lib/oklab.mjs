// Colours as the eye sees them (OKLab), to compare a palette with the ground, the bodies and the colours that are taken.

const linear = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), gamma = (v) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

/** "#rrggbb" or [r, g, b] to [L, a, b]: L 0 black .. 1 white. */
export function oklab(c) {
  const [r, g, b] = (typeof c === "string" ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) : c).map(linear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
/** Lightness, chroma, and hue in degrees. */
export function oklch(c) {
  const [L, a, b] = oklab(c);
  return [L, Math.hypot(a, b), ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360];
}
/** How far apart two colours look; about 0.02 can just be told apart. */
export const apart = (c, d) => { const p = oklab(c), q = oklab(d); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
/** Lightness, chroma and hue to "#rrggbb"; a colour the screen can't show loses chroma until it can. */
export function fromLch(L, C, h) {
  for (let k = C; ; k -= 0.002) {
    const a = Math.max(0, k) * Math.cos((h * Math.PI) / 180), b = Math.max(0, k) * Math.sin((h * Math.PI) / 180);
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
    if (k <= 0 || rgb.every((v) => v >= -0.001 && v <= 1.001)) return "#" + rgb.map((v) => Math.round(Math.min(255, Math.max(0, gamma(Math.max(0, v))))).toString(16).padStart(2, "0")).join("");
  }
}
