import { and, asc, eq, ilike, isNotNull, ne, or, sql, type SQL } from "drizzle-orm";
import { bookings, events, type EventRow } from "@/lib/db/schema";
import type { Database } from "@/lib/db/client";
import { myEventRole, type MyEvent } from "@/lib/events/rules";
import { escapeLike, searchWords } from "@/lib/events/search";
import { pageWindow, toPage, type Page } from "@/lib/pagination";

/**
 * Data access for events: each function takes the database (or a transaction) and returns
 * domain values. Rules live in lib/events/rules.ts; pages call lib/events/service.ts.
 */

/**
 * SQL twin of `hasFinished` in lib/events/rules.ts: true once the event's start plus its duration
 * is at or before `now`. queries.test.ts checks the two agree.
 */
export function finishedSql(now: Date): SQL<boolean> {
  return sql<boolean>`${events.startsAt} + make_interval(mins => ${events.durationMinutes}) <= ${now.toISOString()}::timestamptz`;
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
  const { limit, offset } = pageWindow(page);
  const rows = await db
    .select()
    .from(events)
    .where(and(sql`not ${finishedSql(now)}`, ...searchWords(query).map(wordMatches)))
    .orderBy(asc(events.startsAt), asc(events.id))
    .limit(limit)
    .offset(offset);
  return toPage(rows, page);
}

/**
 * Events `userId` hosts or has a live (not cancelled) booking for. Events that haven't
 * finished come first, soonest first; finished ones follow, most recent first.
 * Hosting wins when someone has also booked their own event.
 */
export async function listMyEvents(
  db: Database,
  { userId, page, now }: { userId: string; page: number; now: Date },
): Promise<Page<MyEvent>> {
  if (!userId) throw new Error("listMyEvents needs the signed-in person's id");

  const isFinished = finishedSql(now);
  const { limit, offset } = pageWindow(page);
  const rows = await db
    .select({ event: events, isFinished, spots: bookings.spots, status: bookings.status })
    .from(events)
    .leftJoin(
      bookings,
      and(eq(bookings.eventId, events.id), eq(bookings.userId, userId), ne(bookings.status, "cancelled")),
    )
    .where(or(eq(events.organizerId, userId), isNotNull(bookings.id)))
    .orderBy(
      isFinished,
      sql`case when ${isFinished} then null else ${events.startsAt} end asc`,
      sql`${events.startsAt} desc`,
      events.id,
    )
    .limit(limit)
    .offset(offset);

  return toPage(
    rows.map((row) => ({ event: row.event, isFinished: row.isFinished, role: myEventRole(row, userId) })),
    page,
  );
}
