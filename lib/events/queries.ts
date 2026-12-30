import { and, asc, between, desc, eq, gt, gte, ilike, inArray, isNotNull, isNull, lt, lte, ne, or, sql, type SQL } from "drizzle-orm";
import { bookings, events, groups, type EventRow } from "@/lib/db/schema";
import { liveBookingSql } from "@/lib/bookings/queries";
import { hostBannedSql, hostNotBannedSql } from "@/lib/admin/ban-sql";
import { partnerPausedSql } from "@/lib/organizations/paused-sql";
import type { Database } from "@/lib/db/client";
import { myEventRole, type MyEvent } from "@/lib/events/rules";
import type { EventVisibility } from "@/lib/events/visibility";
import { EVENTS_BATCH, toEventBatch, type EventBatch, type EventCursor } from "@/lib/events/cursor";
import { isUuid } from "@/lib/uuid";
import type { NewEventInput } from "@/lib/events/new-event";
import { kindsNamed } from "@/lib/events/categories";
import { cityBounds } from "@/lib/events/cities";
import { kindsFor, NO_FILTERS, whenRange, type EventFilters } from "@/lib/events/filters";
import { escapeLike, searchWords } from "@/lib/events/search";
import type { MapBounds } from "@/lib/maps/bounds";
import { pageWindow, toPage, type Page } from "@/lib/pagination";

/**
 * Data access for events: each function takes the database (or a transaction) and returns
 * domain values. Rules live in lib/events/rules.ts; pages call lib/events/service.ts.
 */

/**
 * SQL twin of `hasFinished` in lib/events/rules.ts: true once the event's start plus its duration
 * is at or before `now`. tests/queries.tests/events-search.test.ts checks the two agree.
 */
export function finishedSql(now: Date): SQL<boolean> {
  return sql<boolean>`${events.startsAt} + make_interval(mins => ${events.durationMinutes}) <= ${now.toISOString()}::timestamptz`;
}

/**
 * What every public list asks of an event: public, not cancelled, open to more than a group's members,
 * and neither hidden with a banned host nor waiting for an admin after a red flag (issue #86).
 */
function publiclyListedSql(): SQL {
  return and(eq(events.visibility, "public"), isNull(events.cancelledAt), eq(events.membersOnly, false), hostNotBannedSql(), isNull(events.reviewHeldAt)) as SQL;
}

/**
 * SQL twin of `canOpenEvent` (lib/events/rules.ts) for lists that show a person events by some other
 * link, such as their notifications. tests/queries.tests/notifications.test.ts checks the two agree.
 */
export function canOpenEventSql(userId: string, now: Date): SQL {
  return or(
    and(ne(events.visibility, "private"), sql`exists (select 1 from feature_flags flag where flag.key = 'public_marketplace' and flag.enabled)`),
    // Everyone else's events are never private, but count as private while the public side is off (MED-59).
    and(isNull(events.organizationId), eq(events.organizerId, userId)),
    sql`exists (select 1 from organization_members m where m.organization_id = ${events.organizationId} and m.user_id = ${userId})`,
    sql`exists (select 1 from users viewer where viewer.id = ${userId} and viewer.role = 'admin' and viewer.two_factor_enabled)`,
    sql`exists (
      select 1 from bookings mine
      where mine.event_id = ${events.id} and mine.user_id = ${userId}
        and (${events.cancelledAt} is not null or ${liveBookingSql("mine", now)})
    )`,
  ) as SQL;
}

/**
 * `conditions`, showing only the soonest matching date of each series (MED-55), so a weekly event can't
 * fill a list. It's the soonest that matches: with a filter for the weekend, that is its weekend date.
 * A page's cursor stays outside `conditions`, or the next page would show the next date.
 */
function onePerSeriesSql(db: Database, conditions: (SQL | undefined)[]): SQL {
  const nextDates = db
    .selectDistinctOn([events.seriesId], { id: events.id })
    .from(events)
    .where(and(isNotNull(events.seriesId), ...conditions))
    .orderBy(events.seriesId, asc(events.startsAt), asc(events.id));
  return and(...conditions, or(isNull(events.seriesId), inArray(events.id, nextDates))) as SQL;
}

function insideSql(bounds: MapBounds): SQL {
  return and(between(events.latitude, bounds.south, bounds.north), between(events.longitude, bounds.west, bounds.east)) as SQL;
}

/** A word matches when it appears anywhere in the event's name, kind (sport), venue or area. */
function wordMatches(word: string): SQL {
  const pattern = `%${escapeLike(word)}%`;
  const translatedKinds = kindsNamed(word);
  return or(
    ilike(events.title, pattern),
    ilike(events.kind, pattern),
    ilike(events.venue, pattern),
    ilike(events.area, pattern),
    translatedKinds.length > 0 ? inArray(events.kind, translatedKinds) : undefined,
  ) as SQL;
}

/**
 * The browse filters (issue #63, lib/events/filters.ts) as SQL conditions, so the database does
 * the filtering for both the list and the map. Unset filters add nothing.
 */
export function eventFiltersSql(filters: EventFilters, now: Date): SQL[] {
  const conditions: SQL[] = [];
  if (filters.kind) conditions.push(inArray(events.kind, [...kindsFor(filters.kind)]));
  if (filters.when) {
    const { from, to } = whenRange(filters.when, now);
    conditions.push(gte(events.startsAt, from), lt(events.startsAt, to));
  }
  if (filters.price) conditions.push(lte(events.priceSantim, filters.price === "free" ? 0 : filters.price.maxEtb * 100));
  if (filters.city) conditions.push(insideSql(cityBounds(filters.city)));
  if (filters.hasSpots) conditions.push(sql`${spotsTakenSql(now)} < ${events.capacity}`);
  return conditions;
}

/** Rows after `cursor` in start order, or before it when the most recent come first. */
function pastCursorSql(cursor: EventCursor | null, order: "soonest" | "latest"): SQL | undefined {
  if (!cursor) return undefined;
  const position = sql`(${cursor.startsAt.toISOString()}::timestamptz, ${cursor.id}::uuid)`;
  return order === "soonest" ? sql`(${events.startsAt}, ${events.id}) > ${position}` : sql`(${events.startsAt}, ${events.id}) < ${position}`;
}

/**
 * Events that haven't finished (or been cancelled), match every word of `query` and pass the
 * filters, soonest first, a batch at a time. An empty query and no filters list every event that
 * hasn't finished.
 */
export async function searchEvents(
  db: Database,
  { query, after = null, now, filters = NO_FILTERS }: { query: string; after?: EventCursor | null; now: Date; filters?: EventFilters },
): Promise<EventBatch<EventRow>> {
  const rows = await db
    .select()
    .from(events)
    .where(
      and(
        onePerSeriesSql(db, [sql`not ${finishedSql(now)}`, publiclyListedSql(), ...searchWords(query).map(wordMatches), ...eventFiltersSql(filters, now)]),
        pastCursorSql(after, "soonest"),
      ),
    )
    .orderBy(asc(events.startsAt), asc(events.id))
    .limit(EVENTS_BATCH + 1);
  return toEventBatch(rows);
}

/** Which of a host's events a list shows: the ones that haven't finished, or the ones that have. */
export type HostedView = "upcoming" | "past";

/**
 * What a public profile shows of a person: events they host themselves that any public list would
 * show. A partner's events belong to the partner, even though its owner is their `organizerId`.
 */
export function publiclyHostedSql(hostId: string): SQL {
  return and(eq(events.organizerId, hostId), isNull(events.organizationId), publiclyListedSql()) as SQL;
}

/** The person's public events, a batch at a time: upcoming ones soonest first, past ones most recent first. */
export async function listHostedEvents(
  db: Database,
  { hostId, view, after = null, now }: { hostId: string; view: HostedView; after?: EventCursor | null; now: Date },
): Promise<EventBatch<EventRow>> {
  const past = view === "past";
  const direction = past ? desc : asc;
  const rows = await db
    .select()
    .from(events)
    .where(and(publiclyHostedSql(hostId), past ? finishedSql(now) : sql`not ${finishedSql(now)}`, pastCursorSql(after, past ? "latest" : "soonest")))
    .orderBy(direction(events.startsAt), direction(events.id))
    .limit(EVENTS_BATCH + 1);
  return toEventBatch(rows);
}

/**
 * Events `userId` hosts or has a live booking for (lib/bookings/rules.ts, isLiveBooking). Events that haven't
 * finished come first, soonest first; finished ones follow, most recent first.
 * Hosting wins when someone has also booked their own event.
 */
export async function listMyEvents(
  db: Database,
  {
    userId,
    page,
    now,
    upcomingOnly = false,
  }: {
    userId: string;
    page: number;
    now: Date;
    /** Leave out finished and cancelled events, before paging (the dashboard's "Next up"). */
    upcomingOnly?: boolean;
  },
): Promise<Page<MyEvent>> {
  if (!userId) throw new Error("listMyEvents needs the signed-in person's id");

  const isFinished = finishedSql(now);
  const { limit, offset } = pageWindow(page);
  const rows = await db
    .select({ event: events, isFinished, bookingId: bookings.id, spots: bookings.spots, status: bookings.status })
    .from(events)
    .leftJoin(
      bookings,
      and(eq(bookings.eventId, events.id), eq(bookings.userId, userId), liveBookingSql("bookings", now)),
    )
    .where(
      and(
        or(eq(events.organizerId, userId), isNotNull(bookings.id)),
        upcomingOnly ? and(sql`not ${isFinished}`, isNull(events.cancelledAt)) : undefined,
      ),
    )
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

/**
 * Spots held at the event at `now`: the sum over its live bookings (lib/bookings/rules.ts). Columns are qualified
 * by hand because Drizzle leaves them bare when a query reads one table, and a bare "id" inside
 * this subquery would mean the booking's id.
 */
export function spotsTakenSql(now: Date): SQL<number> {
  return sql<number>`(
    select coalesce(sum(b.spots), 0)::int from ${bookings} as b
    where b.event_id = ${events}.id and ${liveBookingSql("b", now)}
  )`;
}

/** How many people have a confirmed spot at each of these events. Events nobody booked are left out. */
export async function countGoing(db: Database, eventIds: readonly string[]): Promise<Map<string, number>> {
  if (eventIds.length === 0) return new Map();
  const rows = await db
    .select({ eventId: bookings.eventId, going: sql<number>`sum(${bookings.spots})::int` })
    .from(bookings)
    .where(and(inArray(bookings.eventId, [...eventIds]), eq(bookings.status, "confirmed")))
    .groupBy(bookings.eventId);
  return new Map(rows.map(({ eventId, going }) => [eventId, going]));
}

/** One event with what its page needs beyond the row itself. */
export type EventDetails = {
  event: EventRow;
  spotsTaken: number;
  /** The name of the group this is a game of, if any (issue #34). */
  groupName: string | null;
  /** Whether that group carries Meda's verified badge (issue #79). */
  groupVerified: boolean;
  /** Whether an admin banned the host (issue #80): the event page then shows nothing. */
  hostBanned: boolean;
  /** Whether an admin paused the partner running it (MED-18): no new bookings. */
  partnerPaused: boolean;
};

/** The event with this id, or null when there is none (a malformed id included). */
export async function getEventDetails(db: Database, eventId: string, now: Date): Promise<EventDetails | null> {
  if (!isUuid(eventId)) return null;
  const [row] = await db
    .select({
      event: events,
      spotsTaken: spotsTakenSql(now),
      groupName: groups.name,
      groupVerified: sql<boolean>`coalesce(${groups.verifiedAt} is not null, false)`,
      hostBanned: hostBannedSql(),
      partnerPaused: partnerPausedSql(),
    })
    .from(events)
    .leftJoin(groups, eq(groups.id, events.groupId))
    .where(eq(events.id, eventId));
  return row ?? null;
}

/** Stores a new event hosted by `organizerId`. Returns its id. */
export async function insertEvent(
  db: Database,
  {
    organizerId,
    organizationId = null,
    visibility = "public",
    input,
    group,
  }: {
    organizerId: string;
    /** The partner whose event it is (MED-18). */
    organizationId?: string | null;
    /** Only a partner's event can be hidden (MED-19); the database refuses the rest. */
    visibility?: EventVisibility;
    input: NewEventInput;
    group?: { id: string; membersOnly: boolean };
  },
): Promise<string> {
  if (!organizerId) throw new Error("insertEvent needs the host's id");
  const [row] = await db
    .insert(events)
    .values({ ...input, organizerId, organizationId, visibility, groupId: group?.id ?? null, membersOnly: group?.membersOnly ?? false })
    .returning({ id: events.id });
  return row.id;
}

/** What a map pin needs to show. */
export type MapEvent = Pick<
  EventRow,
  "id" | "title" | "kind" | "venue" | "area" | "latitude" | "longitude" | "startsAt" | "durationMinutes" | "priceSantim" | "capacity"
> & { spotsTaken: number };

/**
 * Upcoming events inside `bounds`, soonest first, at most `limit`. Uses events_location_idx; only
 * the visible area is ever loaded (AGENTS.md §10, Lists and maps).
 */
export async function listEventsInArea(
  db: Database,
  { bounds, now, limit, filters = NO_FILTERS }: { bounds: MapBounds; now: Date; limit: number; filters?: EventFilters },
): Promise<MapEvent[]> {
  if (!(limit > 0)) throw new RangeError(`listEventsInArea needs a positive limit, got ${limit}`);
  return db
    .select({
      id: events.id,
      title: events.title,
      kind: events.kind,
      venue: events.venue,
      area: events.area,
      latitude: events.latitude,
      longitude: events.longitude,
      startsAt: events.startsAt,
      durationMinutes: events.durationMinutes,
      priceSantim: events.priceSantim,
      capacity: events.capacity,
      spotsTaken: spotsTakenSql(now),
    })
    .from(events)
    .where(
      onePerSeriesSql(db, [
        insideSql(bounds),
        sql`not ${finishedSql(now)}`,
        publiclyListedSql(),
        ...eventFiltersSql(filters, now),
      ]),
    )
    .orderBy(asc(events.startsAt), asc(events.id))
    .limit(limit);
}

/** An event someone could still book, with how many spots are left. */
export type OpenEvent = { event: EventRow; spotsTaken: number };

/**
 * Events `userId` could book right now, soonest first, at most `limit`: not started, not cancelled,
 * with spots left, not hosted by them and not already booked by them (a live booking).
 * Meda doesn't know where people are yet, so "nearby" means "soonest" for now.
 */
export async function listHappeningSoon(
  db: Database,
  { userId, now, limit }: { userId: string; now: Date; limit: number },
): Promise<OpenEvent[]> {
  if (!userId) throw new Error("listHappeningSoon needs the signed-in person's id");
  if (!(limit > 0)) throw new RangeError(`listHappeningSoon needs a positive limit, got ${limit}`);
  const taken = spotsTakenSql(now);
  return db
    .select({ event: events, spotsTaken: taken })
    .from(events)
    .where(
      onePerSeriesSql(db, [
        gt(events.startsAt, now),
        publiclyListedSql(),
        or(isNull(events.organizerId), ne(events.organizerId, userId)),
        sql`${taken} < ${events.capacity}`,
        sql`not exists (
          select 1 from ${bookings} as mine
          where mine.event_id = ${events}.id and mine.user_id = ${userId} and ${liveBookingSql("mine", now)}
        )`,
      ]),
    )
    .orderBy(asc(events.startsAt), asc(events.id))
    .limit(limit);
}

/** How many other dates of a series an event's page shows. */
const OTHER_DATES_SHOWN = 6;

/** The next publicly listed dates of a series besides `eventId`, soonest first, until each starts. */
export async function listOtherDates(
  db: Database,
  { seriesId, eventId, now }: { seriesId: string; eventId: string; now: Date },
): Promise<Pick<EventRow, "id" | "startsAt" | "durationMinutes">[]> {
  return db
    .select({ id: events.id, startsAt: events.startsAt, durationMinutes: events.durationMinutes })
    .from(events)
    .where(and(eq(events.seriesId, seriesId), ne(events.id, eventId), gt(events.startsAt, now), publiclyListedSql()))
    .orderBy(asc(events.startsAt), asc(events.id))
    .limit(OTHER_DATES_SHOWN);
}

/** The group's games that haven't finished or been cancelled, soonest first, at most `limit`. */
export async function listGroupGames(
  db: Database,
  { groupId, now, limit }: { groupId: string; now: Date; limit: number },
): Promise<OpenEvent[]> {
  return db
    .select({ event: events, spotsTaken: spotsTakenSql(now) })
    .from(events)
    .where(and(eq(events.groupId, groupId), isNull(events.cancelledAt), sql`not ${finishedSql(now)}`, hostNotBannedSql()))
    .orderBy(asc(events.startsAt), asc(events.id))
    .limit(limit);
}
