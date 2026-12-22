import { and, asc, eq, gte, isNull, lt, sql, type SQL } from "drizzle-orm";
import { liveBookingSql } from "@/lib/bookings/queries";
import type { Database } from "@/lib/db/client";
import { bookings, directPayments, events, organizationContacts, userProfiles, type BookingStatus, type EventRow } from "@/lib/db/schema";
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
  "id" | "title" | "venue" | "startsAt" | "durationMinutes" | "capacity" | "priceSantim" | "cancelledAt" | "salesPausedAt" | "reviewHeldAt" | "visibility"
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
  spotsTaken: spotsTakenSql(now),
});

function inView(view: WorkspaceView, now: Date): SQL {
  return view === "past" ? finishedSql(now) : sql`not ${finishedSql(now)}`;
}

/** Upcoming events soonest first (one still running counts as upcoming), past ones latest first; or everything on one day. */
export async function listWorkspaceEvents(
  db: Database,
  { organizationId, when, page, now }: { organizationId: string; when: { view: WorkspaceView } | { from: Date; to: Date }; page: number; now: Date },
): Promise<Page<WorkspaceEvent>> {
  const { limit, offset } = pageWindow(page);
  const chosen = "view" in when ? inView(when.view, now) : and(gte(events.startsAt, when.from), lt(events.startsAt, when.to));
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

/** How many events a calendar day shows before "more". */
export const CALENDAR_DAY_EVENTS = 3;

export type CalendarDay = { events: WorkspaceEvent[]; total: number };

/**
 * Events from `from` until `to` by Addis Ababa day, without cancelled ones: each day's first few and
 * how many it has, so a pitch with an event every hour stays readable and the query stays small.
 */
export async function listCalendarDays(
  db: Database,
  { organizationId, from, to, now }: { organizationId: string; from: Date; to: Date; now: Date },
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
    .where(sql`${ranked.position} <= ${CALENDAR_DAY_EVENTS}`)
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
    .leftJoin(userProfiles, eq(userProfiles.userId, bookings.userId))
    .leftJoin(organizationContacts, eq(organizationContacts.id, bookings.contactId))
    .leftJoin(directPayments, standingPayment)
    .where(and(eq(events.organizationId, organizationId), inView(view, now)))
    .orderBy(sql`${events.startsAt} ${view === "past" ? sql`desc` : sql`asc`}`, events.id, sql`${bookings.status} = 'cancelled'`, asc(bookings.createdAt), bookings.id)
    .limit(limit)
    .offset(offset);
  return toPage(rows, page);
}

export type WorkspaceGuest = { /** Their account, or the partner's own record of them. */ id: string; name: string | null; events: number; spots: number; arrived: number; lastEventAt: Date };

/** People who have booked with the partner, by name: only bookings that hold or held a place count. */
export async function listWorkspaceGuests(
  db: Database,
  { organizationId, page, now }: { organizationId: string; page: number; now: Date },
): Promise<Page<WorkspaceGuest>> {
  const { limit, offset } = pageWindow(page);
  const rows = await db
    .select({
      id: sql<string>`coalesce(${bookings.userId}, ${bookings.contactId}::text)`,
      name: guestNameSql,
      events: sql<number>`count(*)::int`,
      spots: sql<number>`sum(${bookings.spots})::int`,
      arrived: sql<number>`count(${bookings.checkedInAt})::int`,
      lastEventAt: sql<Date>`max(${events.startsAt})`.mapWith(events.startsAt),
    })
    .from(bookings)
    .innerJoin(events, eq(events.id, bookings.eventId))
    .leftJoin(userProfiles, eq(userProfiles.userId, bookings.userId))
    .leftJoin(organizationContacts, eq(organizationContacts.id, bookings.contactId))
    .where(and(eq(events.organizationId, organizationId), liveBookingSql("bookings", now)))
    .groupBy(bookings.userId, userProfiles.name, bookings.contactId, organizationContacts.name)
    .orderBy(sql`lower(${guestNameSql}) asc nulls last`, bookings.userId, bookings.contactId)
    .limit(limit)
    .offset(offset);
  return toPage(rows, page);
}
