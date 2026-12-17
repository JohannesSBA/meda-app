import "server-only";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { readDatabaseUrl } from "@/lib/db/config";
import * as schema from "@/lib/db/schema";

/**
 * The app's only way to reach Postgres. It talks to Neon over HTTP, which is the
 * fastest option for one-off queries from serverless functions.
 *
 * HTTP can't hold an interactive transaction open. Booking a seat needs one
 * (AGENTS.md §10, Capacity), so that work will add a WebSocket `Pool` helper here.
 */
function createDb(url: string) {
  return drizzle({ client: neon(url), schema });
}

export type Database = ReturnType<typeof createDb>;

let db: Database | undefined;

/** Returns the shared Drizzle client, created on first use so builds don't need DATABASE_URL. */
export function getDb(): Database {
  db ??= createDb(readDatabaseUrl(process.env));
  return db;
}
