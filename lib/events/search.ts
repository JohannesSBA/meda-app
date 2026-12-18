/**
 * Rules for reading an event search from the URL. Pure: no database code (the query that
 * uses them is `searchEvents` in lib/events/queries.ts).
 */

/** Longest search text read from the URL; anything after it is ignored. */
export const MAX_SEARCH_LENGTH = 100;
/** Most words a search matches on, so one request can't build a huge query. */
export const MAX_SEARCH_WORDS = 8;

/** The `q` search param, trimmed, with runs of spaces collapsed and cut to MAX_SEARCH_LENGTH. */
export function parseSearchQuery(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value;
  return (raw ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_SEARCH_LENGTH).trim();
}

/** The distinct words of a parsed query, lower-cased, at most MAX_SEARCH_WORDS. */
export function searchWords(query: string): string[] {
  const words = query.toLowerCase().split(" ").filter(Boolean);
  return [...new Set(words)].slice(0, MAX_SEARCH_WORDS);
}

/** Escapes LIKE's wildcards so "%" or "_" in a search match themselves. */
export function escapeLike(word: string): string {
  return word.replace(/[\\%_]/g, (character) => `\\${character}`);
}
