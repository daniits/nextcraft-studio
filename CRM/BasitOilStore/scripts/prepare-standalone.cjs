/**
 * After `next build` (output: "standalone"), copy static assets next to server.js so the
 * standalone folder is self-contained for electron-builder's extraResources.
 */
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const standalone = path.join(root, ".next", "standalone");
if (!fs.existsSync(path.join(standalone, "server.js"))) {
  console.error("Run `next build` first (.next/standalone/server.js missing)");
  process.exit(1);
}

const copy = (from, to) => {
  if (!fs.existsSync(from)) return;
  fs.cpSync(from, to, { recursive: true, force: true });
  console.log(`copied ${path.relative(root, from)} -> ${path.relative(root, to)}`);
};

copy(path.join(root, ".next", "static"), path.join(standalone, ".next", "static"));
copy(path.join(root, "public"), path.join(standalone, "public"));

// Never ship the developer database / env / WhatsApp session.
for (const f of ["prisma/dev.db", "prisma/dev.db-journal", ".env", ".env.local", "data"]) {
  fs.rmSync(path.join(standalone, f), { recursive: true, force: true });
}

// Sanity check: the Prisma query engine must be present.
const engineDir = path.join(standalone, "node_modules", ".prisma", "client");
const engine = fs.existsSync(engineDir) && fs.readdirSync(engineDir).find((f) => f.endsWith(".node"));
if (!engine) {
  console.warn("Prisma engine not traced — copying node_modules/.prisma/client");
  copy(path.join(root, "node_modules", ".prisma", "client"), engineDir);
} else {
  console.log(`prisma engine ok: ${engine}`);
}
