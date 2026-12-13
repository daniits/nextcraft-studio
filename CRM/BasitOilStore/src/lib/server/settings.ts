import "server-only";
import { prisma } from "./db";

export const DEFAULT_SETTINGS = {
  shopName: "BASIT OIL STORE",
  shopTagline: "Oil Change & Auto Lube Service",
  shopAddress: "",
  shopPhone: "",
  receiptFooter: "Thank you for your visit! Drive safe.",
  // Printing (empty printer name = Windows default printer)
  receiptPrinter: "",
  tagPrinter: "",
  labelPrinter: "",
  receiptWidthMm: "80",
  tagWidthMm: "58",
  labelWidthMm: "50",
  labelHeightMm: "25",
  /** RAW = ESC/POS sent directly to the thermal printer (recommended, works with any driver).
   *  HTML = render the print page through the Windows driver. */
  printMode: "RAW",
  /** Characters per line override for ESC/POS (empty = auto: 80mm → 48, 58mm → 32). */
  receiptChars: "",
  printReceiptOnCheckout: "true",
  /** Off by default: one slip (the receipt) per sale. The tag can be ticked per sale or reprinted. */
  printTagOnCheckout: "false",
  silentPrint: "true",
  // Service
  /** reminder / next service after this many months (1 = about 30 days) */
  serviceIntervalMonths: "1",
  kmIntervals: "3000,5000",
  // WhatsApp
  waEnabled: "true",
  waAutoBill: "true",
  waAutoReminder: "true",
  waDelaySeconds: "15",
  billTemplate:
    "Assalam o Alaikum {name}!\nThank you for visiting *{shop}*.\n\nInvoice: {invoiceNo}\nVehicle: {vehicle}\nTotal: {total}\nPaid: {paid}\nRemaining: {remaining}\n\nNext oil change at *{nextKm} KM* or on *{nextDate}*.",
  reminderTemplate:
    "Assalam o Alaikum {name}!\nYour vehicle *{vehicle}* is due for an oil change (last service {lastDate} at {lastKm} KM, next due at {nextKm} KM).\n\nVisit *{shop}* today. Thank you!",
  // Backup: daily automatic copy (+ copy into a Google Drive / OneDrive synced folder)
  autoBackup: "true",
  autoBackupTime: "19:00",
  backupCloudDir: "",
  // Internal
  lastReminderRun: "",
  lastAutoBackupDay: "",
  lastBackupAt: "",
  lastBackupInfo: "",
  /** one-time switch of old 2.5-month reminders to 30 days done */
  reminder30Done: "",
} as const;

export type SettingKey = keyof typeof DEFAULT_SETTINGS;
export type Settings = Record<SettingKey, string>;

export async function getSettings(): Promise<Settings> {
  const rows = await prisma.setting.findMany();
  const out = { ...DEFAULT_SETTINGS } as Settings;
  for (const r of rows) if (r.key in out) out[r.key as SettingKey] = r.value;
  return out;
}

export async function getSetting(key: SettingKey): Promise<string> {
  const row = await prisma.setting.findUnique({ where: { key } });
  return row?.value ?? DEFAULT_SETTINGS[key];
}

export async function setSettings(values: Partial<Record<SettingKey, string>>) {
  const entries = Object.entries(values).filter(([k]) => k in DEFAULT_SETTINGS);
  await prisma.$transaction(
    entries.map(([key, value]) =>
      prisma.setting.upsert({ where: { key }, create: { key, value: String(value) }, update: { value: String(value) } }),
    ),
  );
}

export const bool = (v: string) => v === "true" || v === "1";
