import { inArray } from "drizzle-orm";
import { events, eventSeries, type EventSeriesRow } from "@/lib/db/schema";
import { partnerId } from "@/lib/db/seeds/partners";
import { PEOPLE } from "@/lib/db/seeds/people";
import { daysFrom, isSeeded, seedId, type SeedArea } from "@/lib/db/seeds/shared";
import { seriesEvent } from "@/lib/series/queries";
import { LAST_WEEK, seriesDates } from "@/lib/series/rules";
import { addisAbabaDate } from "@/lib/time";

type SeedSeries = Omit<EventSeriesRow, "id" | "organizationId" | "venue" | "area" | "latitude" | "longitude" | "startsOn" | "endsOn" | "createdAt"> & {
  /** Days from today (past when negative). */
  starts: number;
  ends: number | null;
};

/** Recurring events of Bole Sports Arena (MED-53): each way to repeat, and each way to end. */
const SERIES: Record<string, SeedSeries> = {
  fiveASide: { title: "Weeknight 5-a-side", kind: "5-a-side", repeats: "weekly", intervalWeeks: 1, weekdays: [2, 4], monthWeek: null, starts: -21, ends: null, maxDates: null, startTime: "18:00", durationMinutes: 90, priceSantim: 12_000, payment: "direct", capacity: 14, visibility: "link" },
  keeperCourse: { title: "Goalkeeper course", kind: "Training", repeats: "weekly", intervalWeeks: 2, weekdays: [1], monthWeek: null, starts: -7, ends: null, maxDates: 6, startTime: "16:30", durationMinutes: 120, priceSantim: 0, payment: "online", capacity: 10, visibility: "private" },
  familyDay: { title: "Family football day", kind: "Tournament", repeats: "monthly", intervalWeeks: null, weekdays: [6], monthWeek: LAST_WEEK, starts: 3, ends: 160, maxDates: null, startTime: "09:00", durationMinutes: 240, priceSantim: 0, payment: "online", capacity: 60, visibility: "public" },
};

export const series: SeedArea = {
  name: "series",
  async clear(db) {
    // All of a seeded partner's, with those someone added while testing: they would keep the partner from being deleted.
    const partners = db.select({ id: eventSeries.id }).from(eventSeries).where(isSeeded(eventSeries.organizationId));
    await db.delete(events).where(inArray(events.seriesId, partners));
    await db.delete(eventSeries).where(isSeeded(eventSeries.organizationId));
  },
  async fill(db, now) {
    for (const [key, { starts, ends, ...details }] of Object.entries(SERIES)) {
      const row: EventSeriesRow = {
        ...details,
        id: seedId(`series:${key}`),
        organizationId: partnerId("arena"),
        venue: "Bole community pitch",
        area: "Bole",
        latitude: 8.9935,
        longitude: 38.7861,
        startsOn: addisAbabaDate(daysFrom(now, starts)),
        endsOn: ends === null ? null : addisAbabaDate(daysFrom(now, ends)),
        createdAt: daysFrom(now, Math.min(starts, 0) - 2),
      };
      await db.insert(eventSeries).values(row);
      await db.insert(events).values(seriesDates(row, addisAbabaDate(now)).map((date) => ({ ...seriesEvent(row, date, PEOPLE.tigist.id), id: seedId(`series:${key}:${date}`), createdAt: row.createdAt })));
    }
  },
};
