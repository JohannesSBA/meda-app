import { DrizzleQueryError } from "drizzle-orm";

const HIDDEN = "[hidden]";

/**
 * Takes the values out of a failed database query, in place: Drizzle writes every bound value into
 * the error's message, and Postgres quotes the row in `detail`, so a guest's name or phone number
 * would reach the logs and the alert email. The query, Postgres' message, its code and the constraint
 * stay. The error itself is changed, not a copy, because Next logs the same object again.
 */
export function hideQueryValues(error: unknown): void {
  const seen = new Set<Error>();
  for (let current = error; current instanceof Error && !seen.has(current); current = current.cause) {
    seen.add(current);
    if (!(current instanceof DrizzleQueryError)) continue;
    const message = `Failed query: ${current.query}\nparams: ${HIDDEN}`;
    const withValues = current.message;
    current.stack = current.stack?.replace(withValues, () => message);
    current.message = message;
    current.params = [];
    if (current.cause && "detail" in current.cause) current.cause.detail = HIDDEN;
  }
}
