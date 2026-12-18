import "server-only";
import { Pool as NeonPool } from "@neondatabase/serverless";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle as drizzleNeonWebSocket } from "drizzle-orm/neon-serverless";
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
 * The app's only way to reach Postgres. Neon is reached over WebSockets (Node 22's built-in
 * WebSocket, no extra package); any other Postgres (the local one from `npm run db:up`) over TCP.
 * Both pools support `db.transaction()`, so a seat can be checked and taken in one transaction
 * (AGENTS.md §10, Capacity). See `chooseDatabaseDriver`.
 */
function createDb(url: string): Database {
  switch (chooseDatabaseDriver(url)) {
    case "neon-websocket":
      return drizzleNeonWebSocket({ client: new NeonPool({ connectionString: url }), schema });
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
