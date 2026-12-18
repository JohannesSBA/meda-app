/** Postgres's code for a broken unique constraint or index. */
const UNIQUE_VIOLATION = "23505";

type PgError = { code?: unknown; constraint?: unknown; message?: unknown; cause?: unknown };

/**
 * True when `error` (or an error it wraps: Drizzle puts the driver's error in `cause`) is Postgres
 * refusing a row because it would break the unique index or constraint called `name`. Works for
 * Neon, node-postgres and PGlite, which all pass the code through.
 */
export function isUniqueViolation(error: unknown, name: string): boolean {
  for (let current: unknown = error, depth = 0; current && typeof current === "object" && depth < 5; depth += 1) {
    const { code, constraint, message, cause } = current as PgError;
    if (code === UNIQUE_VIOLATION) {
      return constraint === name || (typeof message === "string" && message.includes(`"${name}"`));
    }
    current = cause;
  }
  return false;
}
