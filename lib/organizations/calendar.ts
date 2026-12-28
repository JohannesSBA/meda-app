import { addisAbabaDate, addisAbabaToUtc } from "@/lib/time";

/** Days and months for the partner calendar (MED-18), as "YYYY-MM-DD" and "YYYY-MM" in Addis Ababa. Pure. */

const DAY_MS = 24 * 60 * 60 * 1000;

/** The month in `?month=`, or the one `now` falls in when it's missing or isn't a real month. */
export function parseMonth(value: string | string[] | undefined, now: Date): string {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw && dayStart(`${raw}-01`) ? raw : addisAbabaDate(now).slice(0, 7);
}

/** The day in `?day=`, or null when it's missing or isn't a real day. */
export function parseDay(value: string | string[] | undefined): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw && dayStart(raw) ? raw : null;
}

/** What the calendar shows: a month, the week that starts on `monday` (MED-56), or one day of every pitch (MED-61). */
export type CalendarSpan = { month: string } | { monday: string } | { day: string };

/** The day in `?day=`, else the week in `?week=`, named by any of its days, else the month in `?month=`. Without any of them it is today, which is what a team opens the calendar for. */
export function parseSpan({ day, week, month }: Record<string, string | string[] | undefined>, now: Date): CalendarSpan {
  const oneDay = parseDay(day);
  if (oneDay) return { day: oneDay };
  const inWeek = parseDay(week);
  if (inWeek) return { monday: mondayOf(inWeek) };
  return month ? { month: parseMonth(month, now) } : { day: addisAbabaDate(now) };
}

/** When a day starts in Addis Ababa, or null when there is no such day. */
export function dayStart(day: string): Date | null {
  return addisAbabaToUtc(day, "00:00");
}

/** The day `count` days after `day` (before, when negative). */
export function addDays(day: string, count: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + count * DAY_MS).toISOString().slice(0, 10);
}

/** 1 for Monday to 7 for Sunday, as opening hours count them. */
export function weekdayOf(day: string): number {
  return new Date(`${day}T00:00:00Z`).getUTCDay() || 7;
}

/** The Monday of the week `day` is in. */
export function mondayOf(day: string): string {
  return addDays(day, 1 - weekdayOf(day));
}

/** The seven days from Monday. */
export function weekDays(monday: string): string[] {
  return Array.from({ length: 7 }, (_, index) => addDays(monday, index));
}

/** The month most of a week is in: its Thursday's. */
export function monthOfWeek(monday: string): string {
  return addDays(monday, 3).slice(0, 7);
}

/** The week to open from a month: this week when it's this month, otherwise the month's first. */
export function weekOfMonth(month: string, today: string): string {
  return mondayOf(today.startsWith(month) ? today : `${month}-01`);
}

export function addMonths(month: string, count: number): string {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year, number - 1 + count, 1)).toISOString().slice(0, 7);
}

/** The months to offer in a menu, latest first: a year of them around the shown one, and always the current one. */
export function monthChoices(shown: string, current: string): string[] {
  const ahead = addMonths(shown, 6);
  const latest = ahead < current ? ahead : current;
  const months = Array.from({ length: 12 }, (_, back) => addMonths(latest, -back));
  return latest === current ? months : [current, ...months];
}

/** The month as whole weeks, Monday first, with the days around it that fill the first and last week. */
export function monthWeeks(month: string): string[][] {
  const afterMonth = `${addMonths(month, 1)}-01`;
  const weeks: string[][] = [];
  for (let monday = mondayOf(`${month}-01`); monday < afterMonth; monday = addDays(monday, 7)) {
    weeks.push(weekDays(monday));
  }
  return weeks;
}
