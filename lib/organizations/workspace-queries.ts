import { and, asc, eq, gte, isNull, lt, sql, type SQL } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { bookings, directPayments, events, organizationContacts, users, type BookingStatus, type EventRow } from "@/lib/db/schema";
import { finishedSql, spotsTakenSql } from "@/lib/events/queries";
import { ADDIS_ABABA_TIME_ZONE } from "@/lib/format";
import { guestNameSql } from "@/lib/people/queries";
import { bookingPaidSql, standingPayment } from "@/lib/payments/direct";
import { pageWindow, toPage, type Page } from "@/lib/pagination";

/** What a partner's workspace lists (MED-18). Every query is limited to one partner's events. */

export const WORKSPACE_VIEWS = ["upcoming", "past"] as const;
export type WorkspaceView = (typeof WORKSPACE_VIEWS)[number];

export type WorkspaceEvent = Pick<
  EventRow,
  "id" | "title" | "venue" | "startsAt" | "durationMinutes" | "capacity" | "priceSantim" | "cancelledAt" | "salesPausedAt" | "reviewHeldAt" | "visibility" | "seriesId"
> & { spotsTaken: number };

const eventFields = (now: Date) => ({
  id: events.id,
  title: events.title,
  venue: events.venue,
  startsAt: events.startsAt,
  durationMinutes: events.durationMinutes,
  capacity: events.capacity,
  priceSantim: events.priceSantim,
  cancelledAt: events.cancelledAt,
  salesPausedAt: events.salesPausedAt,
  reviewHeldAt: events.reviewHeldAt,
  visibility: events.visibility,
  seriesId: events.seriesId,
  spotsTaken: spotsTakenSql(now),
});

function inView(view: WorkspaceView, now: Date): SQL {
  return view === "past" ? finishedSql(now) : sql`not ${finishedSql(now)}`;
}

/** Which events a list shows: upcoming or past ones, all or a series' (MED-53), or everything in a stretch of time. */
export type EventsChosen = { view: WorkspaceView; seriesId?: string } | { from: Date; to: Date };

/** Upcoming events soonest first (one still running counts as upcoming), past ones latest first; or everything on one day. */
export async function listWorkspaceEvents(
  db: Database,
  { organizationId, when, page, now }: { organizationId: string; when: EventsChosen; page: number; now: Date },
): Promise<Page<WorkspaceEvent>> {
  const { limit, offset } = pageWindow(page);
  const chosen = "view" in when ? and(inView(when.view, now), when.seriesId ? eq(events.seriesId, when.seriesId) : undefined) : and(gte(events.startsAt, when.from), lt(events.startsAt, when.to));
  const direction = "view" in when && when.view === "past" ? sql`desc` : sql`asc`;
  const rows = await db
    .select(eventFields(now))
    .from(events)
    .where(and(eq(events.organizationId, organizationId), chosen))
    .orderBy(sql`${events.startsAt} ${direction}`, events.id)
    .limit(limit)
    .offset(offset);
  return toPage(rows, page);
}

/** How many events a calendar day shows before "more": a box in the month has little room, a day of the week plenty. */
export const CALENDAR_DAY_EVENTS = { month: 3, week: 40 } as const;

export type CalendarDay = { events: WorkspaceEvent[]; total: number };

/**
 * Events from `from` until `to` by Addis Ababa day, without cancelled ones: each day's first few and
 * how many it has, so a pitch with an event every hour stays readable and the query stays small.
 */
export async function listCalendarDays(
  db: Database,
  { organizationId, from, to, perDay, now }: { organizationId: string; from: Date; to: Date; perDay: number; now: Date },
): Promise<Map<string, CalendarDay>> {
  const day = sql`(${events.startsAt} at time zone ${sql.raw(`'${ADDIS_ABABA_TIME_ZONE}'`)})::date`;
  const ranked = db.$with("ranked").as(
    db
      .select({
        eventId: sql<string>`${events.id}`.as("event_id"),
        day: sql<string>`${day}::text`.as("day"),
        position: sql<number>`row_number() over (partition by ${day} order by ${events.startsAt}, ${events.id})`.as("position"),
        total: sql<number>`count(*) over (partition by ${day})::int`.as("total"),
      })
      .from(events)
      .where(and(eq(events.organizationId, organizationId), gte(events.startsAt, from), lt(events.startsAt, to), isNull(events.cancelledAt))),
  );
  const rows = await db
    .with(ranked)
    .select({ ...eventFields(now), day: ranked.day, total: ranked.total })
    .from(events)
    .innerJoin(ranked, eq(ranked.eventId, events.id))
    .where(sql`${ranked.position} <= ${perDay}`)
    .orderBy(asc(events.startsAt), asc(events.id));
  const days = new Map<string, CalendarDay>();
  for (const { day: key, total, ...event } of rows) {
    const entry = days.get(key) ?? { events: [], total };
    entry.events.push(event);
    days.set(key, entry);
  }
  return days;
}

export type WorkspaceBooking = {
  id: string;
  guestName: string | null;
  spots: number;
  status: BookingStatus;
  holdExpiresAt: Date | null;
  checkedInAt: Date | null;
  paid: boolean;
  event: Pick<EventRow, "id" | "title" | "startsAt">;
};

/** Bookings across the partner's events, by event: soonest first for upcoming ones, latest first for past ones. */
export async function listWorkspaceBookings(
  db: Database,
  { organizationId, view, page, now }: { organizationId: string; view: WorkspaceView; page: number; now: Date },
): Promise<Page<WorkspaceBooking>> {
  const { limit, offset } = pageWindow(page);
  const rows = await db
    .select({
      id: bookings.id,
      guestName: guestNameSql,
      spots: bookings.spots,
      status: bookings.status,
      holdExpiresAt: bookings.holdExpiresAt,
      checkedInAt: bookings.checkedInAt,
      paid: bookingPaidSql,
      event: { id: events.id, title: events.title, startsAt: events.startsAt },
    })
    .from(bookings)
    .innerJoin(events, eq(events.id, bookings.eventId))
    .leftJoin(users, eq(users.id, bookings.userId))
    .leftJoin(organizationContacts, eq(organizationContacts.id, bookings.contactId))
    .leftJoin(directPayments, standingPayment)
    .where(and(eq(events.organizationId, organizationId), inView(view, now)))
    .orderBy(sql`${events.startsAt} ${view === "past" ? sql`desc` : sql`asc`}`, events.id, sql`${bookings.status} = 'cancelled'`, asc(bookings.createdAt), bookings.id)
    .limit(limit)
    .offset(offset);
  return toPage(rows, page);
}
