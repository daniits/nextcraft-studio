// Applies pending Prisma migrations using node-postgres.
// Fallback for `prisma migrate deploy` on networks where Prisma's engine can't connect
// (e.g. IPv6 advertised but not routable). Writes the same `_prisma_migrations` records
// as Prisma, so `prisma migrate deploy/status` stay in sync afterwards.
//
//   npm run db:deploy:pg
import { createHash, randomUUID } from "node:crypto";
import dns from "node:dns";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";

for (const f of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(f);
  } catch {
    /* not present */
  }
}

// Many home connections can't route IPv6 even when DNS returns it — try IPv4 addresses first
dns.setDefaultResultOrder("ipv4first");

const urls = [process.env.DIRECT_DATABASE_URL, process.env.DATABASE_URL].filter(Boolean);
if (!urls.length) {
  console.error("Set DIRECT_DATABASE_URL (or DATABASE_URL) first.");
  process.exit(1);
}

const dir = "prisma/migrations";
const migrations = readdirSync(dir, { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(join(dir, d.name, "migration.sql")))
  .map((d) => d.name)
  .sort();

/** Connects with the direct URL; if that host can't be reached (DNS / network), falls back to the pooled one. */
async function connect() {
  let lastError;
  for (const [i, connectionString] of urls.entries()) {
    const c = new pg.Client({ connectionString, connectionTimeoutMillis: 15_000 });
    try {
      await c.connect();
      if (i > 0) console.log(`(connected through ${new URL(connectionString).hostname} — the direct host was unreachable)`);
      return c;
    } catch (err) {
      lastError = err;
      await c.end().catch(() => {});
      const host = new URL(connectionString).hostname;
      console.warn(`Couldn't reach ${host} (${err.code ?? err.message})${i < urls.length - 1 ? " — trying the next connection…" : ""}`);
    }
  }
  throw lastError;
}

const client = await connect();

await client.query(`CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
  "id" VARCHAR(36) PRIMARY KEY NOT NULL,
  "checksum" VARCHAR(64) NOT NULL,
  "finished_at" TIMESTAMPTZ,
  "migration_name" VARCHAR(255) NOT NULL,
  "logs" TEXT,
  "rolled_back_at" TIMESTAMPTZ,
  "started_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "applied_steps_count" INTEGER NOT NULL DEFAULT 0
)`);

const applied = new Set(
  (await client.query(`SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`)).rows.map(
    (r) => r.migration_name,
  ),
);

let count = 0;
for (const name of migrations) {
  if (applied.has(name)) continue;
  const sql = readFileSync(join(dir, name, "migration.sql"));
  const checksum = createHash("sha256").update(sql).digest("hex");
  const id = randomUUID();
  process.stdout.write(`Applying ${name} … `);
  try {
    await client.query("BEGIN");
    await client.query(`INSERT INTO "_prisma_migrations" (id, checksum, migration_name, started_at) VALUES ($1, $2, $3, now())`, [id, checksum, name]);
    await client.query(sql.toString("utf8"));
    await client.query(`UPDATE "_prisma_migrations" SET finished_at = now(), applied_steps_count = 1 WHERE id = $1`, [id]);
    await client.query("COMMIT");
    console.log("done");
    count++;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.log("FAILED");
    console.error(err.message);
    await client.end();
    process.exit(1);
  }
}

console.log(count ? `${count} migration(s) applied.` : "Database is already up to date.");
await client.end();
