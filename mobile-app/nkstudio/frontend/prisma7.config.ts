import { defineConfig } from "prisma/config";

// Prisma CLI doesn't read Next.js env files — load them here (later files don't override earlier ones).
for (const file of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(file);
  } catch {
    /* file not present */
  }
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    /**
     * Neon: use the DIRECT (non-pooled) connection string for migrations.
     * Falls back to DATABASE_URL when DIRECT_DATABASE_URL isn't set.
     */
    url: process.env.DIRECT_DATABASE_URL ?? process.env.DATABASE_URL,
  },
});
