import "server-only";
import fs from "node:fs";
import path from "node:path";

let cache: string | null | undefined;

/** Shop logo (public/logo.png) as a data URL for PDFs; undefined if the file can't be read. */
export function shopLogo(): string | undefined {
  if (cache === undefined) {
    try {
      cache = `data:image/png;base64,${fs.readFileSync(path.join(process.cwd(), "public", "logo.png")).toString("base64")}`;
    } catch {
      cache = null;
    }
  }
  return cache ?? undefined;
}
