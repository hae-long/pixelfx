// The light of a quarter-view effect laid over a picture, as the game's graphics card does it: added, a sheet stretched with
// linear filtering, a listed glow from the one soft disc.

/** light as renderIso returns it, frame i of a direction, its pivot at (x, y) of img { w, h, data }; k: how strong. */
export function lay(img, light, dir, i, x, y, k = 1) {
  if (light?.lamps) for (const q of light.lamps[dir][i]) lamp(img, x + q.x, y + q.y, q, k);
  else if (light) stretched(img, light.frames[dir][i], light, x - light.pivot[0], y - light.pivot[1], k);
}
function lamp({ w, h, data }, cx, cy, { rx, ry, c, k: own }, k) {
  const C = [c & 255, (c >>> 8) & 255, (c >>> 16) & 255];
  for (let y = Math.max(0, Math.floor(cy - ry)); y < Math.min(h, cy + ry); y++)
    for (let x = Math.max(0, Math.floor(cx - rx)); x < Math.min(w, cx + rx); x++) {
      const f = 1 - Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry);
      if (f > 0) for (let j = 0; j < 3; j++) data[(y * w + x) * 4 + j] += C[j] * Math.min(1, own * k) * f * f;
    }
}
function stretched({ w, h, data }, f, { w: lw, h: lh, scale: s }, x0, y0, k) {
  const at = (x, y, c) => (x < 0 || y < 0 || x >= lw || y >= lh ? 0 : f[(y * lw + x) * 4 + c]);
  for (let y = Math.max(0, y0); y < Math.min(h, y0 + lh * s); y++) {
    const v = (y - y0 + 0.5) / s - 0.5, b = Math.floor(v), q = v - b;
    for (let x = Math.max(0, x0); x < Math.min(w, x0 + lw * s); x++) {
      const u = (x - x0 + 0.5) / s - 0.5, a = Math.floor(u), p = u - a;
      for (let c = 0; c < 3; c++) {
        const sum = (at(a, b, c) * (1 - p) + at(a + 1, b, c) * p) * (1 - q) + (at(a, b + 1, c) * (1 - p) + at(a + 1, b + 1, c) * p) * q;
        if (sum) data[(y * w + x) * 4 + c] += sum * k;
      }
    }
  }
}
