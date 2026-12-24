// Fingerprints of the side view: node tools/lib/sidehash.mjs <pixelfx folder> <category>... prints "id hash" for every
// effect, over all the pixels of all its frames. tools/iso.mjs verify runs it on two versions and compares.

import { createHash } from "node:crypto";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const [root, ...cats] = process.argv.slice(2);
const { allIds, loadEffect, renderFrames } = await import(pathToFileURL(join(root, "tools", "lib", "fxlib.mjs")).href);
for (const id of allIds().filter((i) => cats.includes(i.split("/")[0]))) {
  const h = createHash("sha1"), r = renderFrames(await loadEffect(id));
  h.update(`${r.w} ${r.h} ${r.n}`);
  for (const f of r.frames) for (const px of [f.color, f.clear]) h.update(px);
  console.log(id, h.digest("hex"));
}
