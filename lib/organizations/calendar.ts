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

/** When a day starts in Addis Ababa, or null when there is no such day. */
export function dayStart(day: string): Date | null {
  return addisAbabaToUtc(day, "00:00");
}

/** The day `count` days after `day` (before, when negative). */
export function addDays(day: string, count: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + count * DAY_MS).toISOString().slice(0, 10);
}

export function addMonths(month: string, count: number): string {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year, number - 1 + count, 1)).toISOString().slice(0, 7);
}

/** The month as whole weeks, Monday first, with the days around it that fill the first and last week. */
export function monthWeeks(month: string): string[][] {
  const first = `${month}-01`;
  const mondayOffset = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7;
  const afterMonth = `${addMonths(month, 1)}-01`;
  const weeks: string[][] = [];
  for (let monday = addDays(first, -mondayOffset); monday < afterMonth; monday = addDays(monday, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, index) => addDays(monday, index)));
  }
  return weeks;
}
