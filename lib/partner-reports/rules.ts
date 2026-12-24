import type { SpaceClosureRow, SpaceHoursRow } from "@/lib/db/schema";
import { addDays, dayStart, mondayOf, weekdayOf } from "@/lib/organizations/calendar";
import { gaps, within, type Stretch } from "@/lib/organizations/day-board";
import { addisAbabaDate } from "@/lib/time";

/**
 * What a partner's report says (MED-63), worked out from its bookings and events. Pure. What was
 * booked counts on the day of the game; what was paid counts on the day it was paid (`lib/money`),
 * so the two never have to match.
 */

/** A booking that was confirmed or cancelled; never a hold someone is still paying for. */
export type ReportBooking = {
  id: string;
  eventId: string;
  /** Their account or contact; null once the account is gone. */
  guestId: string | null;
  guestName: string | null;
  phone: string | null;
  title: string;
  isRental: boolean;
  startsAt: Date;
  durationMinutes: number;
  spaceId: string | null;
  spaceName: string | null;
  spots: number;
  /** False when the booking or its event was cancelled. */
  isOn: boolean;
  priceSantim: number;
  /** What the guest paid and didn't get back. */
  paidSantim: number;
  /** What they still have to pay the partner; nothing once it's cancelled. */
  owedSantim: number;
};

const totalOf = <Row>(rows: readonly Row[], value: (row: Row) => number) => rows.reduce((sum, row) => sum + value(row), 0);

/** Part of a whole, 0 to 1, or null when there is nothing to take a part of. */
export function share(part: number, whole: number): number | null {
  return whole > 0 ? part / whole : null;
}

export type BookingFigures = {
  bookedSantim: number;
  owedSantim: number;
  total: number;
  confirmed: number;
  cancelled: number;
  cancelledShare: number | null;
  /** Over confirmed bookings that cost something. */
  averageSantim: number | null;
  newGuests: number;
  returningGuests: number;
  returningShare: number | null;
};

/** `firstVisits` says when each guest first had a booking with the partner. Someone whose first is in the report is new. */
export function bookingFigures(bookings: readonly ReportBooking[], firstVisits: ReadonlyMap<string, Date>, startsAt: Date): BookingFigures {
  const on = bookings.filter((booking) => booking.isOn);
  const priced = on.filter((booking) => booking.priceSantim > 0);
  const bookedSantim = totalOf(on, (booking) => booking.priceSantim);
  const guests = new Set(on.flatMap(({ guestId }) => (guestId === null ? [] : [guestId])));
  const returningGuests = [...guests].filter((guestId) => (firstVisits.get(guestId) ?? startsAt) < startsAt).length;
  return {
    bookedSantim,
    owedSantim: totalOf(on, (booking) => booking.owedSantim),
    total: bookings.length,
    confirmed: on.length,
    cancelled: bookings.length - on.length,
    cancelledShare: share(bookings.length - on.length, bookings.length),
    averageSantim: priced.length > 0 ? Math.round(bookedSantim / priced.length) : null,
    newGuests: guests.size - returningGuests,
    returningGuests,
    returningShare: share(returningGuests, guests.size),
  };
}

export type PitchRevenue = { spaceId: string | null; /** Null for what isn't on a pitch. */ name: string | null; santim: number; bookings: number };

/** What each pitch brought in, the most first. */
export function revenueByPitch(bookings: readonly ReportBooking[]): PitchRevenue[] {
  const byPitch = Map.groupBy(bookings.filter((booking) => booking.isOn), (booking) => booking.spaceId);
  return [...byPitch]
    .map(([spaceId, rows]) => ({ spaceId, name: rows[0].spaceName, santim: totalOf(rows, (row) => row.priceSantim), bookings: rows.length }))
    .sort((a, b) => b.santim - a.santim || b.bookings - a.bookings);
}

export type BucketSize = "day" | "week" | "month";
/** Days, both included. */
export type RevenueBucket = { from: string; to: string; santim: number };

const MAX_DAY_BUCKETS = 31;
const MAX_WEEK_BUCKETS = 26;

/** The days from `from` to `to`, both included. */
export function daysBetween(from: string, to: string): string[] {
  const days: string[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day);
  return days;
}

/** What was booked over time, by day, week or month so there are never too many bars to read. */
export function revenueOverTime(bookings: readonly ReportBooking[], { from, to }: { from: string; to: string }): { size: BucketSize; buckets: RevenueBucket[] } {
  const days = daysBetween(from, to);
  const size: BucketSize = days.length <= MAX_DAY_BUCKETS ? "day" : days.length <= MAX_WEEK_BUCKETS * 7 ? "week" : "month";
  const bucketOf = (day: string) => (size === "day" ? day : size === "week" ? mondayOf(day) : day.slice(0, 7));
  const santim = new Map<string, number>();
  for (const { isOn, startsAt, priceSantim } of bookings) {
    const bucket = bucketOf(addisAbabaDate(startsAt));
    if (isOn) santim.set(bucket, (santim.get(bucket) ?? 0) + priceSantim);
  }
  const buckets = [...Map.groupBy(days, bucketOf)].map(([bucket, inIt]) => ({ from: inIt[0], to: inIt[inIt.length - 1], santim: santim.get(bucket) ?? 0 }));
  return { size, buckets };
}

/** The smallest round number at or above `value`, to end a chart's axis on. */
export function roundUp(value: number): number {
  if (value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  return power * ([1, 2, 5].find((step) => step * power >= value) ?? 10);
}

/** An event that goes ahead, whether or not anyone booked: it takes its pitch either way. */
export type ReportEvent = { spaceId: string | null; startsAt: Date; durationMinutes: number };
export type ReportSpace = { id: string; createdAt: Date; retiredAt: Date | null };
export type Use = { bookedMinutes: number; openMinutes: number };

const DAY_MINUTES = 24 * 60;
/** Evenings start at 5 PM. */
export const EVENING_MINUTE = 17 * 60;
const SATURDAY = 6;

const overlap = (a: Stretch, b: Stretch) => Math.max(0, Math.min(a.to, b.to) - Math.max(a.from, b.from));
const endOf = ({ startsAt, durationMinutes }: ReportEvent) => new Date(startsAt.getTime() + durationMinutes * 60_000);

/** The busy part of a day, evenings and weekends, and the rest of it. */
function splitDay(weekday: number): { peak: Stretch; quiet: Stretch } {
  const peakFrom = weekday >= SATURDAY ? 0 : EVENING_MINUTE;
  return { quiet: { from: 0, to: peakFrom }, peak: { from: peakFrom, to: DAY_MINUTES } };
}

/** What each thing takes of every day it touches, by `keyOf` the thing and that day. */
function stretchesByDay<Item extends { startsAt: Date; endsAt: Date }>(items: readonly Item[], keyOf: (item: Item, day: string) => string): Map<string, Stretch[]> {
  const byDay = new Map<string, Stretch[]>();
  for (const item of items) {
    for (const day of daysBetween(addisAbabaDate(item.startsAt), addisAbabaDate(item.endsAt))) {
      const midnight = dayStart(day);
      const stretch = midnight ? within(midnight, item.startsAt, item.endsAt) : null;
      if (!stretch || stretch.to <= stretch.from) continue;
      const key = keyOf(item, day);
      byDay.set(key, [...(byDay.get(key) ?? []), stretch]);
    }
  }
  return byDay;
}

const pitchDayKey = ({ spaceId }: { spaceId: string | null }, day: string) => `${spaceId} ${day}`;
const withEnd = (events: readonly ReportEvent[]) => events.map((event) => ({ ...event, endsAt: endOf(event) }));

type UseInput = {
  from: string;
  to: string;
  spaces: readonly ReportSpace[];
  /** Opening hours by pitch. One without any isn't counted: nobody said when it's open. */
  hours: ReadonlyMap<string, readonly Pick<SpaceHoursRow, "weekday" | "opensMinute" | "closesMinute">[]>;
  closures: readonly Pick<SpaceClosureRow, "spaceId" | "startsAt" | "endsAt">[];
  events: readonly ReportEvent[];
};

/**
 * How much of the time the pitches were open they were taken. Closures aren't open time, and time
 * taken outside opening hours isn't counted, so it never passes 100%. A pitch counts from the day it
 * was added to the day it was retired. Null when no pitch has opening hours.
 */
export function pitchUse({ from, to, spaces, hours, closures, events }: UseInput): { all: Use; peak: Use; quiet: Use } | null {
  const counted = spaces.filter(({ id }) => (hours.get(id) ?? []).length > 0);
  if (counted.length === 0) return null;
  const use = { peak: { bookedMinutes: 0, openMinutes: 0 }, quiet: { bookedMinutes: 0, openMinutes: 0 } };
  const days = daysBetween(from, to);
  const takenOn = stretchesByDay(withEnd(events), pitchDayKey);
  const closedOn = stretchesByDay(closures, pitchDayKey);
  for (const { id, createdAt, retiredAt } of counted) {
    const week = new Map((hours.get(id) ?? []).map((day) => [day.weekday, { from: day.opensMinute, to: day.closesMinute }]));
    const [firstDay, lastDay] = [addisAbabaDate(createdAt), retiredAt ? addisAbabaDate(retiredAt) : to];
    for (const day of days) {
      const weekday = weekdayOf(day);
      const opening = week.get(weekday);
      if (!opening || day < firstDay || day > lastDay) continue;
      const key = pitchDayKey({ spaceId: id }, day);
      const open = gaps(opening, (closedOn.get(key) ?? []).toSorted((a, b) => a.from - b.from));
      const taken = takenOn.get(key) ?? [];
      const parts = splitDay(weekday);
      for (const part of ["peak", "quiet"] as const) {
        for (const stretch of open) {
          const openPart = { from: Math.max(stretch.from, parts[part].from), to: Math.min(stretch.to, parts[part].to) };
          use[part].openMinutes += Math.max(0, openPart.to - openPart.from);
          use[part].bookedMinutes += totalOf(taken, (event) => overlap(event, openPart));
        }
      }
    }
  }
  const { peak, quiet } = use;
  return { ...use, all: { bookedMinutes: peak.bookedMinutes + quiet.bookedMinutes, openMinutes: peak.openMinutes + quiet.openMinutes } };
}

export type BusyHours = {
  /** Whole hours of the day, from the first one used to the last. */
  hours: number[];
  /** Minutes played by weekday (Monday first) and then by hour, in the order of `hours`. */
  minutes: number[][];
  busiestWeekday: number;
  busiestHour: number;
};

/** When people play: minutes by weekday and hour, over every event that went ahead. Null when there were none. */
export function busyHours(events: readonly ReportEvent[], { from, to }: { from: string; to: string }): BusyHours | null {
  const week = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));
  for (const [day, played] of stretchesByDay(withEnd(events), (_, on) => on)) {
    if (day < from || day > to) continue;
    const hours = week[weekdayOf(day) - 1];
    hours.forEach((_, hour) => (hours[hour] += totalOf(played, (stretch) => overlap(stretch, { from: hour * 60, to: (hour + 1) * 60 }))));
  }
  const byHour = Array.from({ length: 24 }, (_, hour) => totalOf(week, (hours) => hours[hour]));
  const used = byHour.flatMap((minutes, hour) => (minutes > 0 ? [hour] : []));
  if (used.length === 0) return null;
  const byWeekday = week.map((hours) => totalOf(hours, (minutes) => minutes));
  const hours = Array.from({ length: used[used.length - 1] - used[0] + 1 }, (_, index) => used[0] + index);
  return {
    hours,
    minutes: week.map((day) => hours.map((hour) => day[hour])),
    busiestWeekday: byWeekday.indexOf(Math.max(...byWeekday)) + 1,
    busiestHour: byHour.indexOf(Math.max(...byHour)),
  };
}

export type ReportGuest = Pick<ReportBooking, "guestId" | "guestName" | "phone"> & { bookings: number; cancelled: number; bookedSantim: number; paidSantim: number; owedSantim: number; isNew: boolean };

/** Everyone in the report, who spent the most first. */
export function reportGuests(bookings: readonly ReportBooking[], firstVisits: ReadonlyMap<string, Date>, startsAt: Date): ReportGuest[] {
  const byGuest = Map.groupBy(bookings.filter(({ guestId }) => guestId !== null), (booking) => booking.guestId);
  return [...byGuest]
    .map(([guestId, rows]) => {
      const on = rows.filter((row) => row.isOn);
      return {
        guestId,
        guestName: rows[0].guestName,
        phone: rows[0].phone,
        bookings: on.length,
        cancelled: rows.length - on.length,
        bookedSantim: totalOf(on, (row) => row.priceSantim),
        paidSantim: totalOf(rows, (row) => row.paidSantim),
        owedSantim: totalOf(rows, (row) => row.owedSantim),
        isNew: on.length > 0 && (firstVisits.get(guestId ?? "") ?? startsAt) >= startsAt,
      };
    })
    .sort((a, b) => b.bookedSantim - a.bookedSantim || b.bookings - a.bookings);
}
