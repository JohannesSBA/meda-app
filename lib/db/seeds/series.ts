import { inArray } from "drizzle-orm";
import { events, eventSeries, type EventSeriesRow } from "@/lib/db/schema";
import { partnerId, spaceId, type SpaceKey } from "@/lib/db/seeds/partners";
import { PEOPLE } from "@/lib/db/seeds/people";
import { daysFrom, isSeeded, seedId, type SeedArea } from "@/lib/db/seeds/shared";
import { seriesEvent } from "@/lib/series/queries";
import { LAST_WEEK, seriesDates } from "@/lib/series/rules";
import { addisAbabaDate } from "@/lib/time";

type SeedSeries = Omit<EventSeriesRow, "id" | "organizationId" | "venue" | "area" | "latitude" | "longitude" | "startsOn" | "endsOn" | "createdAt" | "spaceId"> & {
  space: SpaceKey;
  /** Days from today (past when negative). */
  starts: number;
  ends: number | null;
  /** The upcoming date, counted from the next one, that was moved an hour later on its own (MED-54). */
  movedDate?: number;
  /** A date that stayed after the series ended, for the partner to move or cancel (MED-54): days from today. */
  leftOver?: number;
};

/** Recurring events of Bole Sports Arena (MED-53): each way to repeat, each way to end, and what a change can leave behind. */
const SERIES: Record<string, SeedSeries> = {
  fiveASide: { title: "Weeknight 5-a-side", space: "near", kind: "5-a-side", repeats: "weekly", intervalWeeks: 1, weekdays: [2, 4], monthWeek: null, starts: -21, ends: null, maxDates: null, startTime: "18:00", durationMinutes: 90, priceSantim: 12_000, payment: "direct", capacity: 14, visibility: "link", movedDate: 2 },
  keeperCourse: { title: "Goalkeeper course", space: "far", kind: "Training", repeats: "weekly", intervalWeeks: 2, weekdays: [1], monthWeek: null, starts: -7, ends: null, maxDates: 6, startTime: "16:30", durationMinutes: 120, priceSantim: 0, payment: "online", capacity: 10, visibility: "private" },
  familyDay: { title: "Family football day", space: "near", kind: "Tournament", repeats: "monthly", intervalWeeks: null, weekdays: [6], monthWeek: LAST_WEEK, starts: 3, ends: 160, maxDates: null, startTime: "09:00", durationMinutes: 240, priceSantim: 0, payment: "online", capacity: 60, visibility: "public" },
  morningFitness: { title: "Morning fitness", space: "near", kind: "Training", repeats: "weekly", intervalWeeks: 1, weekdays: [1, 3, 5], monthWeek: null, starts: -28, ends: -1, maxDates: null, startTime: "06:30", durationMinutes: 60, priceSantim: 0, payment: "online", capacity: 20, visibility: "link", leftOver: 9 },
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
    for (const [key, { starts, ends, movedDate, leftOver, space, ...details }] of Object.entries(SERIES)) {
      const row: EventSeriesRow = {
        ...details,
        id: seedId(`series:${key}`),
        organizationId: partnerId("arena"),
        spaceId: spaceId(space),
        venue: "Bole community pitch",
        area: "Bole",
        latitude: 8.9935,
        longitude: 38.7861,
        startsOn: addisAbabaDate(daysFrom(now, starts)),
        endsOn: ends === null ? null : addisAbabaDate(daysFrom(now, ends)),
        createdAt: daysFrom(now, Math.min(starts, 0) - 2),
      };
      await db.insert(eventSeries).values(row);
      const today = addisAbabaDate(now);
      const dates = seriesDates(row, today);
      const moved = movedDate === undefined ? undefined : dates.filter((date) => date > today)[movedDate];
      const stayed = leftOver === undefined ? [] : [addisAbabaDate(daysFrom(now, leftOver))];
      await db.insert(events).values(
        [...dates, ...stayed].map((date) => {
          const event = { ...seriesEvent(row, date, PEOPLE.tigist.id), id: seedId(`series:${key}:${date}`), createdAt: row.createdAt };
          if (date !== moved && !stayed.includes(date)) return event;
          return { ...event, startsAt: new Date(event.startsAt.getTime() + 60 * 60 * 1000), seriesEditedAt: daysFrom(now, -1) };
        }),
      );
    }
  },
};
