/**
 * Gives the development Electron binary the shop's identity, so `npm run electron:dev`
 * shows the Basit Oil Store icon/name in the Windows taskbar instead of "Electron".
 * (The installed .exe built by electron-builder gets this from package.json automatically.)
 *
 * Also writes build/icon.ico (PNG-in-ICO) from build/icon.png for the installer.
 * Safe to re-run; skipped on non-Windows. Close the app before running (exe must not be locked).
 */
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const png = path.join(root, "build", "icon.png");
const ico = path.join(root, "build", "icon.ico");

function pngToIco(pngBuf) {
  // ICONDIR (6) + ICONDIRENTRY (16) + PNG payload. Width/height 0 means 256.
  const header = Buffer.alloc(22);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(1, 4); // count
  header.writeUInt8(0, 6); // width 256
  header.writeUInt8(0, 7); // height 256
  header.writeUInt8(0, 8); // palette
  header.writeUInt8(0, 9); // reserved
  header.writeUInt16LE(1, 10); // planes
  header.writeUInt16LE(32, 12); // bpp
  header.writeUInt32LE(pngBuf.length, 14); // size
  header.writeUInt32LE(22, 18); // offset
  return Buffer.concat([header, pngBuf]);
}

(async () => {
  if (!fs.existsSync(png)) return console.log("[brand] build/icon.png missing — skipped");
  fs.writeFileSync(ico, pngToIco(fs.readFileSync(png)));
  console.log("[brand] wrote build/icon.ico");

  if (process.platform !== "win32") return;
  const exe = path.join(root, "node_modules", "electron", "dist", "electron.exe");
  if (!fs.existsSync(exe)) return console.log("[brand] electron.exe not found — skipped");
  try {
    const rcedit = require("rcedit");
    await rcedit(exe, {
      icon: ico,
      "version-string": {
        FileDescription: "Basit Oil Store",
        ProductName: "Basit Oil Store",
        CompanyName: "Basit Oil Store",
        InternalName: "Basit Oil Store",
        OriginalFilename: "electron.exe",
      },
    });
    console.log("[brand] development electron.exe now shows Basit Oil Store icon & name");
  } catch (e) {
    console.log(`[brand] could not edit electron.exe (${e.message.split("\n")[0]}). Close the app and run: npm run brand:dev`);
  }
})();
