import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import type * as schema from "@/lib/db/schema";

/**
 * Any Drizzle Postgres database with Meda's schema: Neon over HTTP in the app (lib/db/client.ts),
 * an in-memory PGlite in tests. Query functions in lib/ take this, so tests can pass a real
 * database without the network.
 */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;
