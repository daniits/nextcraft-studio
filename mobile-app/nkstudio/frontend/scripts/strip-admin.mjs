// Removes the studio admin dashboard from the static export before it is bundled into the
// Android app, so the client-facing app only ships the public site.
import { readdirSync, rmSync } from "node:fs";
import { join } from "node:path";

const out = "out";
let removed = 0;
for (const name of readdirSync(out)) {
  if (name === "admin" || name.startsWith("admin.") || name.startsWith("__next.admin")) {
    rmSync(join(out, name), { recursive: true, force: true });
    removed++;
  }
}
console.log(`[strip-admin] removed ${removed} admin file(s) from ${out}/`);
