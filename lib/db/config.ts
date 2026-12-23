/**
 * Reads the Postgres connection string from the environment.
 * Crashes early with a clear message instead of letting the driver fail later
 * with "Wrong URL scheme or missing user, host or database".
 */
export function readDatabaseUrl(env: Readonly<Record<string, string | undefined>>): string {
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
