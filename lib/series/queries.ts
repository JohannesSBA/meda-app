import { and, asc, eq, gt, isNull } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { events, eventSeries, type EventSeriesRow, type NewEventRow } from "@/lib/db/schema";
import type { NewEventInput } from "@/lib/events/new-event";
import { spotsTakenSql } from "@/lib/events/queries";
import type { EventVisibility } from "@/lib/events/visibility";
import type { SeriesPattern } from "@/lib/series/rules";
import { addisAbabaTime, addisAbabaToUtc } from "@/lib/time";

/** When the series' event on `date` starts. */
export function seriesStart({ startTime }: Pick<EventSeriesRow, "startTime">, date: string): Date {
  const startsAt = addisAbabaToUtc(date, startTime.slice(0, 5));
  if (!startsAt) throw new RangeError(`Expected a day and time, got ${date} ${startTime}`);
  return startsAt;
}

/** One date of a series as a new event. `organizerId` is the partner's owner today, who is paid for it. */
export function seriesEvent(series: EventSeriesRow, date: string, organizerId: string): NewEventRow {
  const { organizationId, title, kind, venue, area, latitude, longitude, durationMinutes, priceSantim, capacity, visibility, payment, spaceId } = series;
  return { organizationId, title, kind, venue, area, latitude, longitude, durationMinutes, priceSantim, capacity, visibility, payment, spaceId, startsAt: seriesStart(series, date), organizerId, seriesId: series.id, seriesDate: date };
}

/** What each new date of a series starts out as. */
export type SeriesDetails = Omit<EventSeriesRow, "id" | "organizationId" | "createdAt" | keyof SeriesPattern>;

/** The series' own details from the form: the time of day of `input`, and no date. */
export function seriesDetails({ startsAt, payment = "online", spaceId = null, ...details }: NewEventInput, visibility: EventVisibility): SeriesDetails {
  return { ...details, payment, spaceId, visibility, startTime: addisAbabaTime(startsAt) };
}

export async function insertSeries(tx: Database, series: SeriesDetails & SeriesPattern & { organizationId: string }): Promise<EventSeriesRow> {
  const [row] = await tx.insert(eventSeries).values(series).returning();
  return row;
}

/** Makes an event for each of `dates`, and returns their ids in that order. */
export async function insertSeriesDates(tx: Database, { series, dates, organizerId }: { series: EventSeriesRow; dates: string[]; organizerId: string }): Promise<string[]> {
  if (dates.length === 0) return [];
  const rows = await tx
    .insert(events)
    .values(dates.map((date) => seriesEvent(series, date, organizerId)))
    .returning({ id: events.id, date: events.seriesDate });
  const idOf = new Map(rows.map((row) => [row.date, row.id]));
  return dates.map((date) => idOf.get(date) as string);
}

/** A partner's series, or null when it isn't theirs. */
export async function findSeries(db: Database, { organizationId, seriesId }: { organizationId: string; seriesId: string }): Promise<EventSeriesRow | null> {
  const [series] = await db
    .select()
    .from(eventSeries)
    .where(and(eq(eventSeries.id, seriesId), eq(eventSeries.organizationId, organizationId)));
  return series ?? null;
}

/** Upcoming dates that stayed when their series ended or changed days, because someone booked them or they were changed on their own (MED-54). */
export async function listLeftOverDates(db: Database, { organizationId, seriesId, now }: { organizationId: string; seriesId: string; now: Date }) {
  return db
    .select({ id: events.id, startsAt: events.startsAt, capacity: events.capacity, spotsTaken: spotsTakenSql(now) })
    .from(events)
    .innerJoin(eventSeries, eq(eventSeries.id, events.seriesId))
    .where(and(eq(eventSeries.id, seriesId), eq(eventSeries.organizationId, organizationId), gt(events.seriesDate, eventSeries.endsOn), isNull(events.cancelledAt), gt(events.startsAt, now)))
    .orderBy(asc(events.startsAt));
}
