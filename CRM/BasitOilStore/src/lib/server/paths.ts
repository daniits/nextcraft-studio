import "server-only";
import fs from "node:fs";
import path from "node:path";

/** Writable data dir: %APPDATA%\Basit Oil Store in the desktop app, ./data in dev. */
export function dataDir(...sub: string[]) {
  const base = path.resolve(process.env.BASIT_DATA_DIR || path.join(process.cwd(), "data"));
  const dir = path.join(base, ...sub);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}
