/**
 * Makes the owner's panel (renews a shop's WhatsApp message package) OUTSIDE this repo:
 *   %USERPROFILE%\BasitOwnerPanel\private-key.pem   the signing key: keep a copy, never share
 *   %USERPROFILE%\BasitOwnerPanel\Owner Panel.html  the page the owner opens
 * and writes the matching public key to src/lib/server/owner-public-key.ts (safe to ship).
 *
 *   npm run owner:panel     (safe to re-run; the key is made only the first time)
 */
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const outDir = path.join(os.homedir(), "BasitOwnerPanel");
const keyFile = path.join(outDir, "private-key.pem");
const publicFile = path.join(root, "src", "lib", "server", "owner-public-key.ts");

if (!fs.existsSync(keyFile)) {
  // a new key would make every installed shop refuse the new codes
  if (fs.existsSync(publicFile)) {
    console.error(`${keyFile} nahi mili. Apni backup copy wahan rakhein.\n(Nayi chaabi banani ho to pehle ${publicFile} delete karein: purani installed apps naye code nahi manengi.)`);
    process.exit(1);
  }
  fs.mkdirSync(outDir, { recursive: true });
  const { privateKey } = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
  fs.writeFileSync(keyFile, privateKey.export({ type: "pkcs8", format: "pem" }), { flag: "wx" });
}

const key = crypto.createPrivateKey(fs.readFileSync(keyFile));
const publicPem = crypto.createPublicKey(key).export({ type: "spki", format: "pem" }).trim();
fs.writeFileSync(
  publicFile,
  `/** Checks renewal codes. Written by scripts/make-owner-panel.cjs; the private key is only with the owner. */\nexport const OWNER_PUBLIC_KEY = \`${publicPem}\`;\n`,
);
const html = fs.readFileSync(path.join(__dirname, "owner-panel.template.html"), "utf8");
fs.writeFileSync(path.join(outDir, "Owner Panel.html"), html.replace("__PRIVATE_KEY__", key.export({ type: "pkcs8", format: "der" }).toString("base64")));
console.log(`Owner panel: ${path.join(outDir, "Owner Panel.html")}`);
