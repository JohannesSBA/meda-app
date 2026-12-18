import { loadEnvConfig } from "@next/env";
import { defineConfig } from "drizzle-kit";

// Load .env.local the same way Next.js does, so drizzle-kit and the app read the same DATABASE_URL.
loadEnvConfig(process.cwd());

/**
 * drizzle-kit settings. `db:generate` and `db:check` work offline from the schema;
 * `db:migrate` and `db:studio` need DATABASE_URL to point at a database:
 * local Postgres (`npm run db:up`) or Neon.
 */
export default defineConfig({
  dialect: "postgresql",
  schema: "./lib/db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
  strict: true,
  verbose: true,
});
