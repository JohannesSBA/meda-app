import "server-only";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { readDatabaseUrl } from "@/lib/db/config";
import * as schema from "@/lib/db/schema";

/**
 * The query API the app's Postgres and the tests' in-memory PGlite share. Code outside this file
 * depends on this type, not on a driver.
 */
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

let db: Database | undefined;

/**
 * The app's only way to reach Postgres: one shared Drizzle client over a connection pool, created
 * on first use so builds don't need DATABASE_URL.
 */
export function getDb(): Database {
  db ??= drizzle({ client: new Pool({ connectionString: readDatabaseUrl(process.env) }), schema });
  return db;
}
