/**
 * Builds release-data/basit.db — the database the installed app starts with on a new computer.
 * Copied from prisma/dev.db, then everything except products (+ their opening stock log)
 * and shop settings is removed. prisma/dev.db itself is never modified.
 *
 *   node scripts/make-release-db.cjs
 */
const fs = require("node:fs");
const path = require("node:path");
const { PrismaClient } = require("@prisma/client");

const root = path.resolve(__dirname, "..");
const src = path.join(root, "prisma", "dev.db");
const outDir = path.join(root, "release-data");
const out = path.join(outDir, "basit.db");

// Kept: products (+ opening stock), shop settings, supplier names/contacts (khata starts at 0) and workers.
const CLEAR = [
  "MessageQueue", "CustomerPayment", "CustomerCharge", "InvoiceItem", "Invoice", "Vehicle", "Customer",
  "SupplierTransaction", "Expense",
];

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  fs.rmSync(out, { force: true });

  // consistent snapshot of the live dev database
  const dev = new PrismaClient({ datasources: { db: { url: `file:${src.replace(/\\/g, "/")}` } } });
  await dev.$executeRawUnsafe(`VACUUM INTO '${out.replace(/\\/g, "/")}'`);
  await dev.$disconnect();

  const db = new PrismaClient({ datasources: { db: { url: `file:${out.replace(/\\/g, "/")}` } } });
  await db.$transaction([
    // stock log: keep only the opening stock of each product
    db.$executeRawUnsafe(`DELETE FROM "StockMovement" WHERE "type" <> 'PURCHASE' OR "supplierId" IS NOT NULL OR "invoiceId" IS NOT NULL`),
    ...CLEAR.map((t) => db.$executeRawUnsafe(`DELETE FROM "${t}"`)),
    db.$executeRawUnsafe(`DELETE FROM sqlite_sequence WHERE name IN (${CLEAR.map((t) => `'${t}'`).join(",")})`),
    db.$executeRawUnsafe(`UPDATE "Supplier" SET "balance" = 0`),
    db.$executeRawUnsafe(`DELETE FROM "Setting" WHERE "key" IN ('lastReminderRun', 'lastAutoBackupDay', 'lastBackupAt', 'lastBackupInfo', 'backupCloudDir', 'waPackage')`),
  ]);
  const counts = {};
  for (const m of ["product", "stockMovement", "setting", "worker", "expense", "invoice", "customer", "supplier"]) counts[m] = await db[m].count();
  await db.$executeRawUnsafe("VACUUM");
  await db.$disconnect();
  console.log("release-data/basit.db", `${Math.round(fs.statSync(out).size / 1024)} KB`, JSON.stringify(counts));
})().catch((e) => {
  console.error("FAILED:", e.message);
  process.exit(1);
});
