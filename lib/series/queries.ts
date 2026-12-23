import { and, eq } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { events, eventSeries, type EventSeriesRow, type NewEventRow } from "@/lib/db/schema";
import type { NewEventInput } from "@/lib/events/new-event";
import type { EventVisibility } from "@/lib/events/visibility";
import type { SeriesPattern } from "@/lib/series/rules";
import { addisAbabaTime, addisAbabaToUtc } from "@/lib/time";

/** One date of a series as a new event. `organizerId` is the partner's owner today, who is paid for it. */
export function seriesEvent(series: EventSeriesRow, date: string, organizerId: string): NewEventRow {
  const { organizationId, title, kind, venue, area, latitude, longitude, durationMinutes, priceSantim, capacity, visibility, payment } = series;
  const startsAt = addisAbabaToUtc(date, series.startTime.slice(0, 5));
  if (!startsAt) throw new RangeError(`Expected a day and time, got ${date} ${series.startTime}`);
  return { organizationId, title, kind, venue, area, latitude, longitude, durationMinutes, priceSantim, capacity, visibility, payment, startsAt, organizerId, seriesId: series.id, seriesDate: date };
}

/** Saves a series and an event for each of `dates`, and returns the events' ids in that order. `input` is the first date. */
export async function insertSeries(
  tx: Database,
  {
    organizationId,
    organizerId,
    visibility,
    input: { startsAt, payment = "online", ...details },
    pattern,
    dates,
  }: { organizationId: string; organizerId: string; visibility: EventVisibility; input: NewEventInput; pattern: SeriesPattern; dates: string[] },
): Promise<string[]> {
  const [series] = await tx
    .insert(eventSeries)
    .values({ ...details, ...pattern, organizationId, visibility, payment, startTime: addisAbabaTime(startsAt) })
    .returning();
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
