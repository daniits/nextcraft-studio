import "server-only";
import fs from "node:fs";
import path from "node:path";
import { prisma } from "./db";
import { dataDir } from "./paths";
import { bool, getSettings, setSettings } from "./settings";
import { toDateInput } from "@/lib/utils";

const PREFIX = "basit-oil-store-";
const KEEP_LOCAL = 30;
const KEEP_CLOUD = 60;

export type BackupResult = { at: string; reason: string; file: string; cloud: string | null; cloudError: string | null };

function log(line: string) {
  try {
    fs.appendFileSync(path.join(dataDir("logs"), "backup.log"), `${new Date().toISOString()} ${line}\n`);
  } catch {
    /* logging must never break a backup */
  }
}

/** Keep only the newest `keep` backup files of ours in a folder. */
function prune(dir: string, keep: number) {
  const old = fs.readdirSync(dir).filter((f) => f.startsWith(PREFIX) && f.endsWith(".db")).sort().reverse().slice(keep);
  for (const f of old) fs.rmSync(path.join(dir, f), { force: true });
}

let running: Promise<BackupResult> | null = null;

/**
 * Consistent snapshot of the whole database (VACUUM INTO) — one file per day,
 * later backups of the same day replace it so each day keeps its latest state.
 * Also copied to the cloud folder (Google Drive / OneDrive synced folder) when set.
 */
export function createBackup(reason: "manual" | "auto" | "close" | "startup" | "test"): Promise<BackupResult> {
  // never run two VACUUMs at once
  if (running) return running;
  running = (async () => {
    const dir = dataDir("backups");
    const name = `${PREFIX}${toDateInput()}.db`;
    const file = path.join(dir, name);
    const tmp = `${file}.tmp`;
    fs.rmSync(tmp, { force: true });
    await prisma.$executeRawUnsafe(`VACUUM INTO '${tmp.replace(/\\/g, "/").replace(/'/g, "''")}'`);
    fs.renameSync(tmp, file);
    prune(dir, KEEP_LOCAL);

    const s = await getSettings();
    let cloud: string | null = null;
    let cloudError: string | null = null;
    const cloudDir = s.backupCloudDir.trim();
    if (cloudDir) {
      try {
        if (!fs.existsSync(cloudDir)) {
          // create the sub folder inside an existing Drive/OneDrive root
          if (!fs.existsSync(path.dirname(cloudDir))) throw new Error(`Folder nahi mila: ${cloudDir}`);
          fs.mkdirSync(cloudDir);
        }
        cloud = path.join(cloudDir, name);
        fs.copyFileSync(file, cloud);
        prune(cloudDir, KEEP_CLOUD);
      } catch (e) {
        cloud = null;
        cloudError = (e as Error).message;
      }
    }

    const result: BackupResult = { at: new Date().toISOString(), reason, file, cloud, cloudError };
    await setSettings({ lastBackupAt: result.at, lastBackupInfo: JSON.stringify(result) });
    log(`${reason} ok ${file}${cloud ? ` -> ${cloud}` : ""}${cloudError ? ` CLOUD FAILED: ${cloudError}` : ""}`);
    return result;
  })()
    .catch((e) => {
      log(`${reason} FAILED ${(e as Error).message}`);
      throw e;
    })
    .finally(() => {
      running = null;
    });
  return running;
}

/**
 * Called every minute: once a day at the set time (default 19:00). If the app was closed at that time,
 * it runs as soon as the app is open again after that time. On startup, also backs up if the last
 * backup is more than a day old.
 */
export async function autoBackupTick(startup = false) {
  const s = await getSettings();
  if (!bool(s.autoBackup)) return;
  const now = new Date();
  const today = toDateInput(now);
  const [h, m] = (s.autoBackupTime || "19:00").split(":").map((x) => Number(x) || 0);
  const due = new Date(now);
  due.setHours(h, m, 0, 0);

  if (now >= due && s.lastAutoBackupDay !== today) {
    await setSettings({ lastAutoBackupDay: today });
    await createBackup("auto");
    return;
  }
  if (startup) {
    const last = s.lastBackupAt ? new Date(s.lastBackupAt).getTime() : 0;
    if (now.getTime() - last > 24 * 3600 * 1000) await createBackup("startup");
  }
}

/** Synced cloud folders found on this computer (Google Drive for Desktop, OneDrive). */
export function detectCloudFolders(): { label: string; path: string }[] {
  const out: { label: string; path: string }[] = [];
  // suggest "<Drive root>\Basit Oil Store Backup" when the Drive root exists; the sub folder is created on first backup
  const add = (label: string, root: string | undefined) => {
    if (!root || !fs.existsSync(root)) return;
    const p = path.join(root, "Basit Oil Store Backup");
    if (!out.some((o) => o.path.toLowerCase() === p.toLowerCase())) out.push({ label, path: p });
  };
  for (const letter of "DEFGHIJKLMNOPQRSTUVWXYZ") add("Google Drive", `${letter}:\\My Drive`);
  // home from env (not os.homedir) so the Next.js build tracer doesn't try to scan the user folder
  const home = process.env.USERPROFILE || process.env.HOME;
  if (home) for (const g of [["My Drive"], ["Google Drive", "My Drive"], ["Google Drive"]]) add("Google Drive", path.join(home, ...g));
  for (const od of [process.env.OneDrive, process.env.OneDriveConsumer, process.env.OneDriveCommercial]) add("OneDrive", od);
  return out;
}
