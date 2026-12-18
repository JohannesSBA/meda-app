/**
 * Reads the Postgres connection string from the environment.
 * Crashes early with a clear message instead of letting the driver fail later
 * with "Wrong URL scheme or missing user, host or database".
 */
export function readDatabaseUrl(env: Readonly<Record<string, string | undefined>>): string {
  const value = env.DATABASE_URL?.trim();
  if (!value) {
    throw new Error(
      "DATABASE_URL is not set. Copy .env.example to .env.local: it points at the local Postgres from `npm run db:up`, or paste a Neon connection string.",
    );
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("DATABASE_URL is not a valid URL. It should start with postgresql://");
  }

  if (url.protocol !== "postgresql:" && url.protocol !== "postgres:") {
    throw new Error(`DATABASE_URL must start with postgresql://, not ${url.protocol}//`);
  }
  if (!url.hostname || !url.pathname.slice(1)) {
    throw new Error("DATABASE_URL must include a host and a database name.");
  }

  return value;
}

/**
 * Which driver reaches the database at `url`.
 * - `neon-websocket`: Neon's serverless driver over WebSockets (its `Pool`). Unlike Neon's HTTP
 *   driver it holds interactive transactions, which booking and payments need (AGENTS.md §10,
 *   Capacity; docs/adr/0001-separate-rules-from-data.md). It only exists on Neon.
 * - `node-postgres`: a normal TCP connection, for any other Postgres, such as the one
 *   `npm run db:up` starts in Docker.
 */
export type DatabaseDriver = "neon-websocket" | "node-postgres";

const NEON_HOST_SUFFIX = ".neon.tech";

export function chooseDatabaseDriver(url: string): DatabaseDriver {
  return new URL(url).hostname.endsWith(NEON_HOST_SUFFIX) ? "neon-websocket" : "node-postgres";
}
