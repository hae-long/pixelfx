// Pieces of pictures packed into one: every frame cut to what is on it, equal pieces kept once.

const WIDEST = 4096; // what every graphics card that runs Wildgrave takes

/** The smallest box round the pixels that test() accepts, with `rim` more all round: [x, y, w, h], or nothing. */
export function boxOf(rgba, w, h, test, rim = 0) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i += 4) {
      if (!test(rgba, i)) continue;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y;
    }
  if (x1 < 0) return null;
  x0 = Math.max(0, x0 - rim); y0 = Math.max(0, y0 - rim); x1 = Math.min(w - 1, x1 + rim); y1 = Math.min(h - 1, y1 + rim);
  return [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
}
export function cutOut(rgba, w, [x, y, cw, ch]) {
  const out = new Uint8ClampedArray(cw * ch * 4);
  for (let j = 0; j < ch; j++) out.set(rgba.subarray(((y + j) * w + x) * 4, ((y + j) * w + x + cw) * 4), j * cw * 4);
  return out;
}

/** Places for rects [{ w, h }] in a strip `width` wide, tall ones first, each as low as it goes: [[x, y]], and the height. */
function place(rects, width) {
  let line = [[0, 0, width]], tall = 0; // the skyline: [x, y, length]
  const at = [];
  for (const i of rects.map((_, i) => i).sort((a, b) => rects[b].h - rects[a].h || rects[b].w - rects[a].w)) {
    const { w, h } = rects[i];
    let best = null;
    for (let s = 0; s < line.length; s++) {
      const x = line[s][0];
      if (x + w > width) break;
      let y = 0, waste = 0;
      for (let k = s; k < line.length && line[k][0] < x + w; k++) y = Math.max(y, line[k][1]);
      for (let k = s; k < line.length && line[k][0] < x + w; k++) waste += (y - line[k][1]) * (Math.min(x + w, line[k][0] + line[k][2]) - Math.max(x, line[k][0]));
      if (!best || y + h < best.y + h || (y === best.y && waste < best.waste)) best = { x, y, waste };
    }
    if (!best) return null;
    at[i] = [best.x, best.y];
    tall = Math.max(tall, best.y + h);
    const end = best.x + w, next = [];
    for (const [x, y, l] of line) {
      if (x < best.x) next.push([x, y, Math.min(l, best.x - x)]);
      if (x + l > end) next.push([Math.max(x, end), y, x + l - Math.max(x, end)]);
    }
    next.push([best.x, best.y + h, w]);
    line = next.sort((a, b) => a[0] - b[0]);
  }
  return { at, h: tall };
}

/**
 * Pack frames [{ data, w, h, box }] (box: the part to keep, or null for an empty frame).
 * Returns { w, h, data, rects: [[x, y, w, h]] }; an empty frame gets one empty pixel.
 */
export function pack(frames) {
  const pieces = [], known = new Map(), which = frames.map((f) => {
    const data = f.box ? cutOut(f.data, f.w, f.box) : new Uint8ClampedArray(4), w = f.box?.[2] ?? 1, h = f.box?.[3] ?? 1, key = `${w}x${h}:` + Buffer.from(data.buffer).toString("latin1");
    if (!known.has(key)) (known.set(key, pieces.length), pieces.push({ w, h, data }));
    return known.get(key);
  });
  const widest = Math.max(...pieces.map((r) => r.w)), area = pieces.reduce((n, r) => n + r.w * r.h, 0);
  if (widest > WIDEST) throw new Error(`a frame ${widest} px wide doesn't fit a sheet of ${WIDEST}`);
  // try widths from the widest piece to a few times a square's side, and keep the smallest sheet
  let best = null;
  const top = Math.min(WIDEST, Math.max(widest, Math.ceil(Math.sqrt(area) * 2.2)));
  for (let i = 0; i <= 48; i++) {
    const W = Math.round(widest + ((top - widest) * i) / 48), p = place(pieces, W);
    if (!p || p.h > WIDEST) continue;
    const used = Math.max(...p.at.map(([x], j) => x + pieces[j].w));
    if (!best || used * p.h < best.w * best.h) best = { w: used, h: p.h, at: p.at };
  }
  if (!best) throw new Error(`the frames don't fit a sheet of ${WIDEST} x ${WIDEST}`);
  const data = new Uint8ClampedArray(best.w * best.h * 4);
  pieces.forEach((p, i) => { const [x, y] = best.at[i]; for (let j = 0; j < p.h; j++) data.set(p.data.subarray(j * p.w * 4, (j + 1) * p.w * 4), ((y + j) * best.w + x) * 4); });
  return { w: best.w, h: best.h, data, rects: which.map((i) => [...best.at[i], pieces[i].w, pieces[i].h]) };
}
