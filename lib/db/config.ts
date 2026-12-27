type Env = Readonly<Record<string, string | undefined>>;

/**
 * AletCloud's free database takes 7 connections from us (10, less the 3 Postgres keeps for superusers). During a
 * deploy two copies of the app share them, and `npm run admin` needs one.
 */
const DEFAULT_POOL_SIZE = 3;

/** How long a query waits for a free connection before it fails. */
const CONNECTION_TIMEOUT_MS = 10_000;

/**
 * Reads the Postgres connection string from the environment.
 * Crashes early with a clear message instead of letting the driver fail later
 * with "Wrong URL scheme or missing user, host or database".
 */
export function readDatabaseUrl(env: Env): string {
  const value = env.DATABASE_URL?.trim();
  if (!value) {
    throw new Error(
      "DATABASE_URL is not set. Copy .env.example to .env.local: it points at the local Postgres from `npm run db:up`.",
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

/** The most connections one copy of the app opens. Further queries wait for a free one. */
export function readPoolSize(env: Env): number {
  const value = env.DATABASE_POOL_SIZE?.trim();
  if (!value) return DEFAULT_POOL_SIZE;
  const size = Number(value);
  if (!Number.isInteger(size) || size < 1) {
    throw new Error(`DATABASE_POOL_SIZE must be a whole number of at least 1, not "${value}".`);
  }
  return size;
}

export function readPoolOptions(env: Env) {
  return { connectionString: readDatabaseUrl(env), max: readPoolSize(env), connectionTimeoutMillis: CONNECTION_TIMEOUT_MS };
}
