/**
 * Applies every migration in drizzle/ that DATABASE_URL doesn't have yet. `npm run db:migrate` runs
 * it by hand, and the Docker image runs it before the server starts. Plain JavaScript, because the
 * image has no TypeScript runner.
 */
import nextEnv from "@next/env";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

/** Any fixed number: whoever holds it is migrating, and the next one waits its turn. */
const MIGRATION_LOCK = 20_261_222;

nextEnv.loadEnvConfig(process.cwd());
const connectionString = process.env.DATABASE_URL?.trim();
if (!connectionString) throw new Error("DATABASE_URL is not set, so there is no database to migrate.");

const client = new pg.Client({ connectionString });
await client.connect();
try {
  // Waiting longer would hold up the version that is still serving people.
  await client.query("set lock_timeout = '30s'");
  await client.query("select pg_advisory_lock($1)", [MIGRATION_LOCK]);
  await migrate(drizzle({ client }), { migrationsFolder: "./drizzle" });
  console.info("Migrations are up to date.");
} finally {
  // Closing the connection gives the lock back.
  await client.end();
}
