import { and, eq, isNotNull, ne, or, sql } from "drizzle-orm";
import { bookings, events, type BookingStatus, type EventRow } from "@/lib/db/schema";
import type { Database } from "@/lib/db/client";
import { pageWindow, toPage, type Page } from "@/lib/pagination";

/** The person's part in an event: they host it, or they have a booking for it. */
export type MyEventRole = { kind: "hosting" } | { kind: "booked"; spots: number; status: Exclude<BookingStatus, "cancelled"> };

export type MyEvent = {
  event: EventRow;
  role: MyEventRole;
  /** True once the event's start time plus its duration has passed. */
  isFinished: boolean;
};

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

  const isFinished = sql<boolean>`${events.startsAt} + make_interval(mins => ${events.durationMinutes}) <= ${now.toISOString()}::timestamptz`;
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
    rows.map((row) => ({ event: row.event, isFinished: row.isFinished, role: roleFor(row, userId) })),
    page,
  );
}

function roleFor(
  row: { event: EventRow; spots: number | null; status: BookingStatus | null },
  userId: string,
): MyEventRole {
  if (row.event.organizerId === userId) return { kind: "hosting" };
  if (row.spots === null || row.status === null || row.status === "cancelled") {
    throw new Error(`Event ${row.event.id} matched without a hosting role or a live booking`);
  }
  return { kind: "booked", spots: row.spots, status: row.status };
}
