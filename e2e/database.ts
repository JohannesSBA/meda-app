import { drizzle } from "drizzle-orm/node-postgres";
import { Client, Pool } from "pg";
import * as schema from "@/lib/db/schema";

/**
 * The Postgres the end-to-end tests run against. Never the database in your .env: the tests
 * write to it, so they get their own database (`meda_e2e`) on the local Postgres from
 * `npm run db:up`, or on CI's Postgres service. Override with E2E_DATABASE_URL.
 */
export const E2E_DATABASE_URL =
  process.env.E2E_DATABASE_URL ?? "postgresql://meda:meda@localhost:5432/meda_e2e";

/** The database admin seeded by global-setup.ts. */
export const E2E_ADMIN_ID = "e2e-admin";
/** The e2e server's CRON_SECRET, so specs can call scheduled-job routes (playwright.config.ts). */
export const E2E_CRON_SECRET = "e2e-cron-secret-0123456789abcdefghij";

/** Refuses anything that looks like a real database, so a stray variable can't point the tests at Neon. */
export function assertTestDatabase(url: string): void {
  const { hostname, pathname } = new URL(url);
  if (hostname.endsWith(".neon.tech")) throw new Error(`E2E_DATABASE_URL points at Neon (${hostname}); use a local Postgres`);
  if (!pathname.slice(1).includes("e2e")) {
    throw new Error(`E2E_DATABASE_URL's database name must contain "e2e" so tests never write to a real one (got ${pathname.slice(1)})`);
  }
}

/** Creates the e2e database if this Postgres doesn't have it yet. */
export async function ensureTestDatabase(): Promise<void> {
  assertTestDatabase(E2E_DATABASE_URL);
  const admin = new URL(E2E_DATABASE_URL);
  const name = admin.pathname.slice(1);
  admin.pathname = "/postgres";
  const client = new Client({ connectionString: admin.toString() });
  try {
    await client.connect();
  } catch (error) {
    throw new Error(
      `End-to-end tests need Postgres at ${admin.host}. Start it with \`npm run db:up\` (or set E2E_DATABASE_URL).`,
      { cause: error },
    );
  }
  try {
    const { rowCount } = await client.query("select 1 from pg_database where datname = $1", [name]);
    // The name was checked by assertTestDatabase and is quoted as an identifier.
    if (!rowCount) await client.query(`create database "${name.replaceAll('"', '""')}"`);
  } finally {
    await client.end();
  }
}

function connect() {
  const pool = new Pool({ connectionString: E2E_DATABASE_URL, max: 2 });
  return { pool, db: drizzle({ client: pool, schema }) };
}

/**
 * A Drizzle client for seeding test data. Call `close()` in `afterAll`. The connection opens on
 * first use and reopens after `close()`: with fullyParallel, one worker can run a describe
 * block's `beforeAll`/`afterAll` more than once, and an ended pool can't be used again.
 */
export function openTestDatabase() {
  assertTestDatabase(E2E_DATABASE_URL);
  let current: ReturnType<typeof connect> | null = null;
  return {
    schema,
    get db() {
      current ??= connect();
      return current.db;
    },
    async close() {
      const ending = current;
      current = null;
      await ending?.pool.end();
    },
  };
}
