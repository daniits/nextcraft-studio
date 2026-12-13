import "server-only";
import { runMigrations } from "./migrate";
import { startWhatsAppService } from "./whatsapp";
import { runReminders, switchRemindersTo30Days } from "./reminders";
import { autoBackupTick } from "./backup";

const g = globalThis as unknown as { __basitBooted?: boolean };

/** Runs once per server process (called from instrumentation.ts). */
export async function bootstrap() {
  if (g.__basitBooted) return;
  g.__basitBooted = true;

  await runMigrations();
  await startWhatsAppService().catch((e) => console.error("[boot] whatsapp", e));

  // Daily reminder job: on startup, then hourly check (runs once per calendar day).
  await switchRemindersTo30Days().catch((e) => console.error("[boot] reminder 30 days", e));
  const tick = () => runReminders().catch((e) => console.error("[boot] reminders", e));
  setTimeout(tick, 10_000);
  setInterval(tick, 60 * 60 * 1000);

  // Daily backup at the set time (default 19:00) + catch-up on startup; checked every minute.
  const backup = (startup = false) => autoBackupTick(startup).catch((e) => console.error("[boot] backup", e));
  setTimeout(() => backup(true), 20_000);
  setInterval(() => backup(), 60 * 1000);
  console.log("[boot] Basit Oil Store server ready");
}
