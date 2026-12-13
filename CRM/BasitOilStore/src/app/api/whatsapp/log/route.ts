import fs from "node:fs";
import path from "node:path";
import { handle, ok } from "@/lib/server/api";
import { dataDir } from "@/lib/server/paths";

/** Last lines of the WhatsApp log (newest first), to see on the shop's PC why messages don't go. */
export const GET = handle(async () => {
  const file = path.join(dataDir("logs"), "whatsapp.log");
  const lines = fs.existsSync(file) ? fs.readFileSync(file, "utf8").trim().split("\n").filter(Boolean) : [];
  return ok(lines.slice(-60).reverse());
});
