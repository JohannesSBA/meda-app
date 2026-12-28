/**
 * Applies every migration in drizzle/ that DATABASE_URL doesn't have yet. `npm run db:migrate` runs
 * it by hand, and the Docker image runs it before the server starts. Plain JavaScript, because the
 * image has no TypeScript runner.
 */
import { readFileSync } from "node:fs";
import nextEnv from "@next/env";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

/** Any fixed number: whoever holds it is migrating, and the next one waits its turn. */
const MIGRATION_LOCK = 20_261_222;

/**
 * drizzle/0000_start.sql replaced the 55 migrations before it (MED-29) and carries the date of the last
 * one, so a database that has them all skips it. One that stopped earlier can't: the start would create
 * tables that are already there.
 */
async function refuseUnfinishedOldDatabase() {
  const { rows: [table] } = await client.query("select to_regclass('drizzle.__drizzle_migrations') as name");
  if (!table.name) return;
  const { rows: [last] } = await client.query("select max(created_at)::bigint as date from drizzle.__drizzle_migrations");
  const [start] = JSON.parse(readFileSync("./drizzle/meta/_journal.json", "utf8")).entries;
  if (last.date === null || Number(last.date) >= start.when) return;
  throw new Error(
    "This database stopped at an older migration that is no longer here. On your own machine, start again with `npm run db:reset`. " +
      "To keep its data, first run `npm run db:migrate` from commit 78fd5ebb, the last one with every old migration.",
  );
}

nextEnv.loadEnvConfig(process.cwd());
const connectionString = process.env.DATABASE_URL?.trim();
if (!connectionString) throw new Error("DATABASE_URL is not set, so there is no database to migrate.");

const client = new pg.Client({ connectionString });
await client.connect();
try {
  // Waiting longer would hold up the version that is still serving people.
  await client.query("set lock_timeout = '30s'");
  await client.query("select pg_advisory_lock($1)", [MIGRATION_LOCK]);
  await refuseUnfinishedOldDatabase();
  await migrate(drizzle({ client }), { migrationsFolder: "./drizzle" });
  console.info("Migrations are up to date.");
} finally {
  // Closing the connection gives the lock back.
  await client.end();
}
