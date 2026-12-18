/** Meda shows times in East Africa Time unless the user picks another zone. */
export const ADDIS_ABABA_TIME_ZONE = "Africa/Addis_Ababa";

/** Short label shown next to times in ADDIS_ABABA_TIME_ZONE. */
export const ADDIS_ABABA_ZONE_LABEL = "EAT";

const LOCALE = "en-US";

/**
 * Formats an amount stored as integer santim (1 ETB = 100 santim) for display.
 * Whole amounts drop the decimals: 15000 -> "150 ETB", 15050 -> "150.50 ETB".
 */
export function formatEtb(santim: number): string {
  if (!Number.isInteger(santim) || santim < 0) {
    throw new RangeError(`Expected a non-negative whole number of santim, got ${santim}`);
  }
  if (santim === 0) return "Free";
  const hasCents = santim % 100 !== 0;
  const birr = new Intl.NumberFormat(LOCALE, {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(santim / 100);
  return `${birr} ETB`;
}

/** "4:00 PM" in Addis Ababa time. */
export function formatTime(iso: string, timeZone = ADDIS_ABABA_TIME_ZONE): string {
  return new Intl.DateTimeFormat(LOCALE, {
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  }).format(new Date(iso));
}

/** "4:00 – 5:30 PM" style range for an event that starts at `iso` and lasts `minutes`. */
export function formatTimeRange(
  iso: string,
  minutes: number,
  timeZone = ADDIS_ABABA_TIME_ZONE,
): string {
  const start = new Date(iso);
  const end = new Date(start.getTime() + minutes * 60_000);
  return new Intl.DateTimeFormat(LOCALE, {
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  }).formatRange(start, end);
}

/** "Saturday" in Addis Ababa time. */
export function formatWeekday(iso: string, timeZone = ADDIS_ABABA_TIME_ZONE): string {
  return new Intl.DateTimeFormat(LOCALE, { weekday: "long", timeZone }).format(new Date(iso));
}

/** "Sat" in Addis Ababa time. */
export function formatShortWeekday(iso: string, timeZone = ADDIS_ABABA_TIME_ZONE): string {
  return new Intl.DateTimeFormat(LOCALE, { weekday: "short", timeZone }).format(new Date(iso));
}

/** Calendar day in Addis Ababa time as "YYYY-MM-DD", for grouping. */
export function dayKey(iso: string, timeZone = ADDIS_ABABA_TIME_ZONE): string {
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone,
  }).format(new Date(iso));
}

/** "Sat, Dec 19" in Addis Ababa time. */
export function formatShortDate(iso: string, timeZone = ADDIS_ABABA_TIME_ZONE): string {
  return new Intl.DateTimeFormat(LOCALE, { weekday: "short", month: "short", day: "numeric", timeZone }).format(
    new Date(iso),
  );
}

/** "December 2026" in Addis Ababa time. */
export function formatMonthYear(iso: string, timeZone = ADDIS_ABABA_TIME_ZONE): string {
  return new Intl.DateTimeFormat(LOCALE, { month: "long", year: "numeric", timeZone }).format(new Date(iso));
}
