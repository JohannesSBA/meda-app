import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "@/lib/db/schema";

/**
 * The Postgres the end-to-end tests run against. Never the database in your .env: the tests
 * write to it, so they get their own database (`meda_e2e`) on the local Postgres from
 * `npm run db:up`, or on CI's Postgres service. Override with E2E_DATABASE_URL.
 */
export const E2E_DATABASE_URL =
  process.env.E2E_DATABASE_URL ?? "postgresql://meda:meda@localhost:5432/meda_e2e";

/** Refuses anything that looks like a real database, so a stray variable can't point the tests at Neon. */
export function assertTestDatabase(url: string): void {
  const { hostname, pathname } = new URL(url);
  if (hostname.endsWith(".neon.tech")) throw new Error(`E2E_DATABASE_URL points at Neon (${hostname}); use a local Postgres`);
  if (!pathname.slice(1).includes("e2e")) {
    throw new Error(`E2E_DATABASE_URL's database name must contain "e2e" so tests never write to a real one (got ${pathname.slice(1)})`);
  }
}

/** A Drizzle client for seeding test data. Call `close()` when done. */
export function openTestDatabase() {
  assertTestDatabase(E2E_DATABASE_URL);
  const pool = new Pool({ connectionString: E2E_DATABASE_URL, max: 2 });
  return { db: drizzle({ client: pool, schema }), schema, close: () => pool.end() };
}
