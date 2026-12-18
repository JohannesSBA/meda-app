import { and, asc, ilike, or, sql, type SQL } from "drizzle-orm";
import { events, type EventRow } from "@/lib/db/schema";
import type { Database } from "@/lib/db/client";
import { pageWindow, toPage, type Page } from "@/lib/pagination";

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

/** A word matches when it appears anywhere in the event's name, kind (sport), venue or area. */
function wordMatches(word: string): SQL {
  const pattern = `%${escapeLike(word)}%`;
  return or(
    ilike(events.title, pattern),
    ilike(events.kind, pattern),
    ilike(events.venue, pattern),
    ilike(events.area, pattern),
  ) as SQL;
}

/**
 * Events that haven't finished yet and match every word of `query`, soonest first.
 * An empty query lists every event that hasn't finished.
 */
export async function searchEvents(
  db: Database,
  { query, page, now }: { query: string; page: number; now: Date },
): Promise<Page<EventRow>> {
  const notFinished = sql`${events.startsAt} + make_interval(mins => ${events.durationMinutes}) > ${now.toISOString()}::timestamptz`;
  const { limit, offset } = pageWindow(page);
  const rows = await db
    .select()
    .from(events)
    .where(and(notFinished, ...searchWords(query).map(wordMatches)))
    .orderBy(asc(events.startsAt), asc(events.id))
    .limit(limit)
    .offset(offset);
  return toPage(rows, page);
}
