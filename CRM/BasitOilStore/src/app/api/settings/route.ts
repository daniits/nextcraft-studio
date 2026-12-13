import { z } from "zod";
import { handle, ok, parseBody } from "@/lib/server/api";
import { getSettings, setSettings, type SettingKey } from "@/lib/server/settings";

export const GET = handle(async () => ok(await getSettings()));

export const PUT = handle(async (req: Request) => {
  const body = await parseBody(req, z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])));
  const values = Object.fromEntries(Object.entries(body).map(([k, v]) => [k, String(v)])) as Partial<Record<SettingKey, string>>;
  for (const k of ["lastReminderRun", "lastAutoBackupDay", "lastBackupAt", "lastBackupInfo"] as const) delete values[k];
  await setSettings(values);
  return ok(await getSettings());
});
