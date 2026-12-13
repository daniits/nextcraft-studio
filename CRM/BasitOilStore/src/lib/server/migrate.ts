import "server-only";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { prisma } from "./db";

/**
 * Applies prisma/migrations/*\/migration.sql that haven't been applied yet, so the packaged
 * desktop app can create/upgrade its SQLite file on startup without shipping the Prisma CLI.
 *
 * Applied migrations are recorded in Prisma's own `_prisma_migrations` table, written exactly
 * the way `prisma migrate` writes it (sha256 checksum of the file, epoch-ms timestamps).
 * There is therefore one migration history, and `prisma migrate dev` / `migrate deploy`
 * see no drift on a database this runner created, and vice-versa.
 */
export async function runMigrations() {
  const dir = process.env.MIGRATIONS_DIR || path.join(process.cwd(), "prisma", "migrations");
  if (!fs.existsSync(dir)) {
    console.warn(`[migrate] migrations dir not found: ${dir}`);
    return;
  }

  // Same DDL Prisma Migrate uses for SQLite.
  await prisma.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
    "id"                    TEXT PRIMARY KEY NOT NULL,
    "checksum"              TEXT NOT NULL,
    "finished_at"           DATETIME,
    "migration_name"        TEXT NOT NULL,
    "logs"                  TEXT,
    "rolled_back_at"        DATETIME,
    "started_at"            DATETIME NOT NULL DEFAULT current_timestamp,
    "applied_steps_count"   INTEGER UNSIGNED NOT NULL DEFAULT 0
)`);

  const migrations = fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(dir, d.name, "migration.sql")))
    .map((d) => d.name)
    .sort();

  await adoptLegacyTable(dir);

  const applied = new Set(
    (
      await prisma.$queryRawUnsafe<{ migration_name: string }[]>(
        `SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`,
      )
    ).map((r) => r.migration_name),
  );

  for (const name of migrations) {
    if (applied.has(name)) continue;
    const file = path.join(dir, name, "migration.sql");
    const buf = fs.readFileSync(file);
    const statements = buf
      .toString("utf8")
      .split(/;\s*(?:\r?\n|$)/)
      .map((s) => s.replace(/^\s*--.*$/gm, "").trim())
      .filter(Boolean);

    console.log(`[migrate] applying ${name} (${statements.length} statements)`);
    const startedAt = Date.now();
    await prisma.$transaction(async (tx) => {
      for (const stmt of statements) await tx.$executeRawUnsafe(stmt);
      await recordMigration(tx, name, buf, startedAt);
    });
  }
}

async function recordMigration(
  db: Pick<typeof prisma, "$executeRawUnsafe">,
  name: string,
  sql: Buffer,
  startedAt = Date.now(),
) {
  await db.$executeRawUnsafe(
    `INSERT INTO "_prisma_migrations" (id, checksum, finished_at, migration_name, logs, rolled_back_at, started_at, applied_steps_count)
     VALUES (?, ?, ?, ?, NULL, NULL, ?, 1)`,
    crypto.randomUUID(),
    crypto.createHash("sha256").update(sql).digest("hex"),
    Date.now(),
    name,
    startedAt,
  );
}

/**
 * Earlier builds tracked migrations in a separate `_app_migrations` table, which
 * `prisma migrate dev` reports as schema drift. Move those records into
 * `_prisma_migrations` and drop the old table.
 */
async function adoptLegacyTable(dir: string) {
  const legacy = await prisma.$queryRawUnsafe<{ name: string }[]>(
    `SELECT name FROM sqlite_master WHERE type='table' AND name='_app_migrations'`,
  );
  if (!legacy.length) return;

  const rows = await prisma.$queryRawUnsafe<{ name: string }[]>(`SELECT name FROM "_app_migrations"`);
  const known = new Set(
    (await prisma.$queryRawUnsafe<{ migration_name: string }[]>(`SELECT migration_name FROM "_prisma_migrations"`)).map(
      (r) => r.migration_name,
    ),
  );
  await prisma.$transaction(async (tx) => {
    for (const { name } of rows) {
      const file = path.join(dir, name, "migration.sql");
      if (known.has(name) || !fs.existsSync(file)) continue;
      await recordMigration(tx, name, fs.readFileSync(file));
    }
    await tx.$executeRawUnsafe(`DROP TABLE "_app_migrations"`);
  });
  console.log(`[migrate] moved ${rows.length} record(s) from _app_migrations to _prisma_migrations`);
}
