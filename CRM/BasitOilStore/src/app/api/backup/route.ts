import fs from "node:fs";
import path from "node:path";
import { handle, ok, searchParam } from "@/lib/server/api";
import { createBackup, detectCloudFolders } from "@/lib/server/backup";

/**
 * GET              → fresh backup as a file download (also kept in <data>/backups and the cloud folder)
 * GET ?detect=1    → Google Drive / OneDrive folders found on this computer
 * POST ?reason=..  → take a backup now, returns where it was saved (used by the app on close and "Abhi backup lo")
 * Restore: close the app and replace basit.db in the data folder with a backup file.
 */
export const GET = handle(async (req: Request) => {
  if (searchParam(req, "detect") === "1") return ok(detectCloudFolders());
  const r = await createBackup("manual");
  const buf = fs.readFileSync(r.file);
  return new Response(buf, {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="${path.basename(r.file)}"`,
      "Content-Length": String(buf.length),
    },
  });
});

export const POST = handle(async (req: Request) => {
  const reason = searchParam(req, "reason") === "close" ? "close" : "test";
  return ok(await createBackup(reason));
});
