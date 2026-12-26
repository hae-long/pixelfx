// Another version of this repository, unpacked next to the logs to compare with. A commit never changes, so it is kept.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./fxlib.mjs";

/** The last commit drawn for the quarter view alone, in the game's common 46 colours: what the effects were before 2026-12-26. */
export const QUARTER = "4fbfe5f";
const git = (...a) => execFileSync("git", a, { cwd: ROOT, encoding: "utf8" }).trim();
export const commitOf = (name) => git("rev-parse", `${name}^{commit}`);

/** The folder with src, tools and package.json of a commit. */
export function unpacked(name) {
  const sha = commitOf(name).slice(0, 12), dir = join(ROOT, ".look", "log", `at-${sha}`);
  if (existsSync(dir)) return dir;
  const tmp = `${dir}.${process.pid}`;
  mkdirSync(tmp, { recursive: true });
  git("archive", "-o", join(tmp, "base.tar"), sha, "src", "tools", "package.json");
  execFileSync("tar", ["-xf", "base.tar"], { cwd: tmp });
  try {
    renameSync(tmp, dir);
  } catch (e) {
    rmSync(tmp, { recursive: true, force: true }); // another process was faster
    if (!existsSync(dir)) throw e;
  }
  return dir;
}
