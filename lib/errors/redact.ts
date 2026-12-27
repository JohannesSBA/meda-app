/** Replaces the value of any key that looks like a secret before it is logged or emailed. */
export const REDACTED = "[redacted]";

/**
 * Key names (case-insensitive, matched anywhere in the key) whose values must never
 * leave the server in a log line or an alert email: a login error must not leak the
 * password that came with it.
 */
const SENSITIVE_KEY_PATTERN =
  /passw(or)?d|secret|token|api[-_]?key|authorization|cookie|^otp|otp$|^pin$|card[-_]?number|cvv|cvc/i;

const MAX_DEPTH = 6;

/** What someone typed in a search box: on a partner's guest list, a guest's name or phone number. */
const SEARCH_PARAM = "q";

/**
 * Redacts searches and sensitive query parameters in a path or URL, keeping the rest for debugging:
 * "/callback?token=abc&page=2" -> "/callback?token=%5Bredacted%5D&page=2".
 */
export function redactUrl(pathOrUrl: string): string {
  const queryStart = pathOrUrl.indexOf("?");
  if (queryStart === -1) return pathOrUrl;
  const hashStart = pathOrUrl.indexOf("#", queryStart);
  const query = pathOrUrl.slice(queryStart + 1, hashStart === -1 ? undefined : hashStart);
  const params = new URLSearchParams(query);
  for (const key of new Set(params.keys())) {
    if (key === SEARCH_PARAM || SENSITIVE_KEY_PATTERN.test(key)) params.set(key, REDACTED);
  }
  // The fragment never reaches the server in a real request; drop it rather than risk a token.
  return `${pathOrUrl.slice(0, queryStart)}?${params.toString()}`;
}

/**
 * Returns a JSON-safe deep copy of `value` with sensitive fields replaced by REDACTED.
 * Handles cycles, Errors, Dates, Maps and Sets so any context can be passed in safely.
 */
export function redact(value: unknown): unknown {
  return redactValue(value, 0, new WeakSet());
}

function redactValue(value: unknown, depth: number, seen: WeakSet<object>): unknown {
  if (value === null || typeof value !== "object") {
    if (typeof value === "bigint") return value.toString();
    if (typeof value === "function") return `[function ${value.name || "anonymous"}]`;
    if (typeof value === "symbol") return value.toString();
    return value;
  }
  if (seen.has(value)) return "[circular]";
  if (depth >= MAX_DEPTH) return "[truncated]";
  seen.add(value);

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? "Invalid Date" : value.toISOString();
  }
  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      ...("code" in value && typeof value.code === "string" ? { code: value.code } : {}),
      ...(value.cause !== undefined ? { cause: redactValue(value.cause, depth + 1, seen) } : {}),
    };
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactValue(item, depth + 1, seen));
  }
  const entries: Iterable<[unknown, unknown]> =
    value instanceof Map
      ? value.entries()
      : value instanceof Set
        ? Array.from(value).map((item, index) => [index, item] as [unknown, unknown])
        : Object.entries(value);

  const result: Record<string, unknown> = {};
  for (const [rawKey, item] of entries) {
    const key = String(rawKey);
    result[key] = SENSITIVE_KEY_PATTERN.test(key) ? REDACTED : redactValue(item, depth + 1, seen);
  }
  return result;
}
