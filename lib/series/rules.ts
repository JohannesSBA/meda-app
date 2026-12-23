import { addDays, addMonths } from "@/lib/organizations/calendar";

/**
 * Recurring events (MED-53): how a pattern becomes dates. Pure, so the form, the server and the tests
 * share it. Dates are calendar days in Addis Ababa ("YYYY-MM-DD"); weekdays run from 1 (Monday) to 7.
 */

export const SERIES_REPEATS = ["weekly", "monthly"] as const;
export type SeriesRepeats = (typeof SERIES_REPEATS)[number];

export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;
/** Which one of a weekday in its month. The last one is its own choice, because some months have five. */
export const LAST_WEEK = 5;
export const MONTH_WEEKS = [1, 2, 3, 4, LAST_WEEK] as const;

export const SERIES_LIMITS = {
  /** "Every week" up to "every 4 weeks". */
  intervalMax: 4,
  datesMin: 2,
  datesMax: 200,
  /** How far ahead dates are made: 12 weeks. */
  daysAhead: 84,
} as const;

/** What a change to one date of a series covers (MED-54). */
export const SERIES_SCOPES = ["one", "later"] as const;
export type SeriesScope = (typeof SERIES_SCOPES)[number];

/** Why a date and the later ones can't change together. */
export type LaterRefusal =
  | "started"
  | "cancelled"
  | "not-host"
  /** The date stayed when its series ended or changed days. */
  | "left-over"
  /** The days can't change: that adds dates. */
  | "paused"
  | "no-owner"
  | "feature-disabled";

type Ends = {
  /** The last day a date may fall on. At most one of `endsOn` and `maxDates` is set; with neither it never ends. */
  endsOn: string | null;
  maxDates: number | null;
};

export type SeriesPattern = Ends & {
  repeats: SeriesRepeats;
  /** Weekly only: every this many weeks. */
  intervalWeeks: number | null;
  /** Weekly: the days of the week. Monthly: exactly one. */
  weekdays: number[];
  /** Monthly only: which one of that weekday, as in `MONTH_WEEKS`. */
  monthWeek: number | null;
  /** The series starts on the first matching day from here. */
  startsOn: string;
};

function weekdayOf(day: string): number {
  return new Date(`${day}T00:00:00Z`).getUTCDay() || 7;
}

/** The `week`-th `weekday` of a month ("YYYY-MM"). */
function nthWeekday(month: string, week: number, weekday: number): string {
  if (week === LAST_WEEK) {
    const lastDay = addDays(`${addMonths(month, 1)}-01`, -1);
    return addDays(lastDay, -((weekdayOf(lastDay) - weekday + 7) % 7));
  }
  const firstDay = `${month}-01`;
  return addDays(firstDay, ((weekday - weekdayOf(firstDay) + 7) % 7) + (week - 1) * 7);
}

/** Every matching day from `startsOn` on, without end. The weeks are counted from the week of the first one. */
function* matchingDays({ repeats, intervalWeeks, weekdays, monthWeek, startsOn }: SeriesPattern): Generator<string> {
  if (weekdays.length === 0) throw new RangeError("A series needs at least one weekday");
  if (repeats === "monthly") {
    if (monthWeek === null) throw new RangeError("A monthly series needs its week of the month");
    for (let month = startsOn.slice(0, 7); ; month = addMonths(month, 1)) {
      const day = nthWeekday(month, monthWeek, weekdays[0]);
      if (day >= startsOn) yield day;
    }
  }
  if (!intervalWeeks) throw new RangeError("A weekly series needs its number of weeks");
  const days = weekdays.toSorted((a, b) => a - b);
  let first = startsOn;
  while (!days.includes(weekdayOf(first))) first = addDays(first, 1);
  for (let monday = addDays(first, 1 - weekdayOf(first)); ; monday = addDays(monday, intervalWeeks * 7)) {
    for (const weekday of days) {
      const day = addDays(monday, weekday - 1);
      if (day >= first) yield day;
    }
  }
}

/**
 * The series' dates from its start until 12 weeks after `today`, or only the first one when it
 * starts later than that. Empty when it ends before its first date.
 */
export function seriesDates(pattern: SeriesPattern, today: string): string[] {
  const horizon = addDays(today, SERIES_LIMITS.daysAhead);
  const dates: string[] = [];
  for (const day of matchingDays(pattern)) {
    const isOver = (pattern.endsOn !== null && day > pattern.endsOn) || (pattern.maxDates !== null && dates.length >= pattern.maxDates);
    if (isOver || (day > horizon && dates.length > 0)) break;
    dates.push(day);
  }
  return dates;
}

/** The rest of the series from one of its dates on, as if it started there: a count of dates leaves out the ones before. */
export function patternFrom(pattern: SeriesPattern, date: string): SeriesPattern {
  if (pattern.maxDates === null) return { ...pattern, startsOn: date };
  let before = 0;
  for (const day of matchingDays(pattern)) {
    if (day >= date) break;
    before += 1;
  }
  return { ...pattern, startsOn: date, maxDates: pattern.maxDates - before };
}

/** Whether two patterns that start together make the same dates. */
export function isSamePattern(a: SeriesPattern, b: SeriesPattern): boolean {
  const key = ({ repeats, intervalWeeks, weekdays, monthWeek, endsOn, maxDates }: SeriesPattern) =>
    JSON.stringify([repeats, intervalWeeks, weekdays.toSorted((x, y) => x - y), monthWeek, endsOn, maxDates]);
  return key(a) === key(b);
}

/** Whether a date is left over from before its series ended or changed days, so it no longer follows the series. */
export function isLeftOver(series: Pick<SeriesPattern, "endsOn">, seriesDate: string | null): boolean {
  return series.endsOn !== null && seriesDate !== null && seriesDate > series.endsOn;
}
