/**
 * Addis Ababa is UTC+3 all year (East Africa Time has no daylight saving), so a local date and
 * time converts to UTC by subtracting three hours. Kept in one place so the rule isn't repeated.
 */
export const ADDIS_ABABA_UTC_OFFSET_HOURS = 3;

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * The UTC instant of a wall-clock date ("2026-12-19") and time ("16:00") in Addis Ababa, or null
 * when either isn't a real date or time (such as "2026-02-30" or "25:00").
 */
export function addisAbabaToUtc(date: string, time: string): Date | null {
  const day = DATE.exec(date);
  const clock = TIME.exec(time);
  if (!day || !clock) return null;
  const [year, month, dayOfMonth] = [Number(day[1]), Number(day[2]), Number(day[3])];
  const utc = new Date(Date.UTC(year, month - 1, dayOfMonth, Number(clock[1]) - ADDIS_ABABA_UTC_OFFSET_HOURS, Number(clock[2])));
  // Date.UTC rolls 30 February over into March; refuse instead of guessing.
  const local = new Date(utc.getTime() + ADDIS_ABABA_UTC_OFFSET_HOURS * 3_600_000);
  if (local.getUTCFullYear() !== year || local.getUTCMonth() !== month - 1 || local.getUTCDate() !== dayOfMonth) return null;
  return utc;
}

/** The Addis Ababa calendar date ("2026-12-19") of an instant, for date inputs. */
export function addisAbabaDate(at: Date): string {
  return new Date(at.getTime() + ADDIS_ABABA_UTC_OFFSET_HOURS * 3_600_000).toISOString().slice(0, 10);
}

/** The Addis Ababa wall-clock time ("16:00") of an instant, for time inputs. */
export function addisAbabaTime(at: Date): string {
  return new Date(at.getTime() + ADDIS_ABABA_UTC_OFFSET_HOURS * 3_600_000).toISOString().slice(11, 16);
}
