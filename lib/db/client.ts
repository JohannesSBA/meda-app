import "server-only";
import { neon } from "@neondatabase/serverless";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle as drizzleNeonHttp } from "drizzle-orm/neon-http";
import { drizzle as drizzleNodePostgres } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { chooseDatabaseDriver, readDatabaseUrl } from "@/lib/db/config";
import * as schema from "@/lib/db/schema";

/**
 * The query API every driver shares. Code outside this file depends on this type,
 * not on a driver, so it works the same against Neon and against local Postgres.
 */
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

/**
 * The app's only way to reach Postgres. Neon is reached over HTTP; any other
 * Postgres (the local one from `npm run db:up`) over TCP. See `chooseDatabaseDriver`.
 *
 * HTTP can't hold an interactive transaction open. Booking a seat needs one
 * (AGENTS.md §10, Capacity), so that work will add a WebSocket `Pool` helper here.
 */
function createDb(url: string): Database {
  switch (chooseDatabaseDriver(url)) {
    case "neon-http":
      return drizzleNeonHttp({ client: neon(url), schema });
    case "node-postgres":
      return drizzleNodePostgres({ client: new Pool({ connectionString: url }), schema });
  }
}

let db: Database | undefined;

/** Returns the shared Drizzle client, created on first use so builds don't need DATABASE_URL. */
export function getDb(): Database {
  db ??= createDb(readDatabaseUrl(process.env));
  return db;
}
