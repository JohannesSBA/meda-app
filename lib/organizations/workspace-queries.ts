import { and, asc, desc, eq, gte, ilike, isNotNull, isNull, lt, not, or, sql, type SQL } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { bookings, directPayments, eventNotes, events, eventSeries, organizationContacts, organizationSpaces, payments, users, type BookingStatus, type EventRow, type EventSeriesRow, type OrganizationSpaceRow } from "@/lib/db/schema";
import { finishedSql, spotsTakenSql } from "@/lib/events/queries";
import { escapeLike, searchWords } from "@/lib/events/search";
import { ADDIS_ABABA_TIME_ZONE } from "@/lib/format";
import { addDays, dayStart } from "@/lib/organizations/calendar";
import { hasDates, type EventsFilter, type EventState, type WorkspaceView } from "@/lib/organizations/event-filter";
import { listSpaces } from "@/lib/organizations/spaces";
import { guestNameSql } from "@/lib/people/queries";
import { bookingPaidSql } from "@/lib/payments/direct-sql";
import { pageWindow, toPage, type Page } from "@/lib/pagination";

/** What a partner's workspace lists (MED-18). Every query is limited to one partner's events. */

export type WorkspaceEvent = Pick<
  EventRow,
  "id" | "title" | "venue" | "startsAt" | "durationMinutes" | "capacity" | "priceSantim" | "cancelledAt" | "salesPausedAt" | "reviewHeldAt" | "visibility" | "seriesId" | "isRental"
> & { /** Who booked the pitch, for a rental (MED-61). Null once the partner erased them. */ renterName: string | null; spotsTaken: number; /** The pitch or room it is on. */ spaceName: string | null };

const spaceNameSql = sql<string | null>`(select s.name from ${organizationSpaces} as s where s.id = ${events}.space_id)`;

const renterNameSql = sql<string | null>`(
  select c.name from ${bookings} as b inner join ${organizationContacts} as c on c.id = b.contact_id
  where ${events}.is_rental and b.event_id = ${events}.id limit 1
)`;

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
  isRental: events.isRental,
  renterName: renterNameSql,
  spotsTaken: spotsTakenSql(now),
  spaceName: spaceNameSql,
});

function inView(view: WorkspaceView, now: Date): SQL {
  return view === "past" ? finishedSql(now) : sql`not ${finishedSql(now)}`;
}

/** An event as the list and the export show it: with who came, what it took and what the team wrote down (MED-57). */
export type ListedEvent = WorkspaceEvent & Pick<EventRow, "kind" | "area"> & { arrived: number; collectedSantim: number; note: string | null };

/** Spots of the guests who were checked in. */
const arrivedSql = sql<number>`(
  select coalesce(sum(b.spots), 0)::int from ${bookings} as b
  where b.event_id = ${events}.id and b.status = 'confirmed' and b.checked_in_at is not null
)`;

/** What guests paid for the event, through Chapa or to the partner, and didn't get back. By event, so it still counts guests who deleted their account. */
const collectedSantimSql = sql<number>`(
  coalesce((select sum(p.amount_santim) from ${payments} as p where p.event_id = ${events}.id and p.status = 'paid'), 0)
  + coalesce((select sum(d.amount_santim) from ${directPayments} as d where d.event_id = ${events}.id and d.undone_at is null), 0)
)`.mapWith(Number);

function inState(state: EventState): SQL | undefined {
  if (state === "cancelled") return isNotNull(events.cancelledAt);
  const stopped = or(isNotNull(events.salesPausedAt), isNotNull(events.reviewHeldAt)) as SQL;
  return and(isNull(events.cancelledAt), state === "stopped" ? stopped : not(stopped));
}

/** When a day that `parseEventsFilter` let through starts. */
function startOf(day: string): Date {
  const start = dayStart(day);
  if (!start) throw new RangeError(`Expected a day like 2026-12-22, got ${day}`);
  return start;
}

function matching(filter: EventsFilter, now: Date): (SQL | undefined)[] {
  const { view, query, from, to, kind, seriesId, spaceId, state } = filter;
  return [
    hasDates(filter) ? undefined : inView(view, now),
    ...searchWords(query).map((word) => {
      const pattern = `%${escapeLike(word)}%`;
      return or(ilike(events.title, pattern), ilike(events.venue, pattern), ilike(events.area, pattern));
    }),
    from ? gte(events.startsAt, startOf(from)) : undefined,
    to ? lt(events.startsAt, startOf(addDays(to, 1))) : undefined,
    kind ? eq(events.kind, kind) : undefined,
    seriesId ? eq(events.seriesId, seriesId) : undefined,
    spaceId ? eq(events.spaceId, spaceId) : undefined,
    state ? inState(state) : undefined,
  ];
}

type FilteredEvents = { organizationId: string; filter: EventsFilter; now: Date };

/** Soonest first, except past events, which come latest first. Pitches booked by one guest aren't events to the team: they are in the calendar and with the bookings. */
function filteredEvents(db: Database, { organizationId, filter, now }: FilteredEvents) {
  const direction = filter.view === "past" && !hasDates(filter) ? sql`desc` : sql`asc`;
  return db
    .select({ ...eventFields(now), kind: events.kind, area: events.area, arrived: arrivedSql, collectedSantim: collectedSantimSql, note: eventNotes.body })
    .from(events)
    .leftJoin(eventNotes, eq(eventNotes.eventId, events.id))
    .where(and(eq(events.organizationId, organizationId), eq(events.isRental, false), ...matching(filter, now)))
    .orderBy(sql`${events.startsAt} ${direction}`, events.id);
}

/** A page of the partner's events that match. One still running counts as upcoming. */
export async function listWorkspaceEvents(db: Database, { page, ...request }: FilteredEvents & { page: number }): Promise<Page<ListedEvent>> {
  const { limit, offset } = pageWindow(page);
  return toPage(await filteredEvents(db, request).limit(limit).offset(offset), page);
}

/** Every event that matches, for the export. */
export async function listAllWorkspaceEvents(db: Database, request: FilteredEvents): Promise<ListedEvent[]> {
  return filteredEvents(db, request);
}

/** What the list can be narrowed to: the types of event the partner has had, its recurring events and its pitches. */
export async function listFilterChoices(db: Database, organizationId: string): Promise<{ kinds: string[]; series: EventSeriesRow[]; spaces: OrganizationSpaceRow[] }> {
  const kinds = await db.selectDistinct({ kind: events.kind }).from(events).where(and(eq(events.organizationId, organizationId), eq(events.isRental, false))).orderBy(events.kind);
  const series = await db.select().from(eventSeries).where(eq(eventSeries.organizationId, organizationId)).orderBy(asc(eventSeries.title), desc(eventSeries.startsOn), eventSeries.id);
  return { kinds: kinds.map(({ kind }) => kind), series, spaces: await listSpaces(db, organizationId) };
}

/** One of the partner's events, or null when it isn't theirs or is a pitch booked by one guest. */
export async function findWorkspaceEvent(db: Database, { organizationId, eventId }: { organizationId: string; eventId: string }): Promise<EventRow | null> {
  const [event] = await db.select().from(events).where(and(eq(events.id, eventId), eq(events.organizationId, organizationId), eq(events.isRental, false)));
  return event ?? null;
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
  { organizationId, spaceId, from, to, perDay, now }: { organizationId: string; /** Only events on this pitch, when set. */ spaceId: string | null; from: Date; to: Date; perDay: number; now: Date },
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
      .where(and(eq(events.organizationId, organizationId), gte(events.startsAt, from), lt(events.startsAt, to), isNull(events.cancelledAt), spaceId ? eq(events.spaceId, spaceId) : undefined)),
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

/** An event on one day of the calendar, with what it took so far, to tell what is still to pay. */
export type DayEvent = WorkspaceEvent & Pick<EventRow, "spaceId"> & { collectedSantim: number };

/** Everything that goes ahead between `from` and `to`, also when it started before, soonest first. */
export async function listDayEvents(db: Database, { organizationId, spaceId, from, to, now }: { organizationId: string; spaceId: string | null; from: Date; to: Date; now: Date }): Promise<DayEvent[]> {
  return db
    .select({ ...eventFields(now), spaceId: events.spaceId, collectedSantim: collectedSantimSql })
    .from(events)
    .where(and(eq(events.organizationId, organizationId), isNull(events.cancelledAt), lt(events.startsAt, to), sql`not ${finishedSql(from)}`, spaceId ? eq(events.spaceId, spaceId) : undefined))
    .orderBy(asc(events.startsAt), asc(events.id));
}

/** What is on now or comes next, whichever day that is, or null when nothing is coming up. */
export async function findNextUp(db: Database, { organizationId, spaceId, now }: { organizationId: string; spaceId: string | null; now: Date }): Promise<DayEvent | null> {
  const [next] = await db
    .select({ ...eventFields(now), spaceId: events.spaceId, collectedSantim: collectedSantimSql })
    .from(events)
    .where(and(eq(events.organizationId, organizationId), isNull(events.cancelledAt), sql`not ${finishedSql(now)}`, spaceId ? eq(events.spaceId, spaceId) : undefined))
    .orderBy(asc(events.startsAt), asc(events.id))
    .limit(1);
  return next ?? null;
}

export type WorkspaceBooking = {
  id: string;
  guestName: string | null;
  spots: number;
  status: BookingStatus;
  holdExpiresAt: Date | null;
  checkedInAt: Date | null;
  paid: boolean;
  event: Pick<EventRow, "id" | "title" | "startsAt" | "isRental"> & { spaceName: string | null };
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
      event: { id: events.id, title: events.title, startsAt: events.startsAt, isRental: events.isRental, spaceName: spaceNameSql },
    })
    .from(bookings)
    .innerJoin(events, eq(events.id, bookings.eventId))
    .leftJoin(users, eq(users.id, bookings.userId))
    .leftJoin(organizationContacts, eq(organizationContacts.id, bookings.contactId))
    .where(and(eq(events.organizationId, organizationId), inView(view, now)))
    .orderBy(sql`${events.startsAt} ${view === "past" ? sql`desc` : sql`asc`}`, events.id, sql`${bookings.status} = 'cancelled'`, asc(bookings.createdAt), bookings.id)
    .limit(limit)
    .offset(offset);
  return toPage(rows, page);
}
