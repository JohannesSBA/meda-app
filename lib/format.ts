import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/locales";

/** Meda shows times in East Africa Time unless the user picks another zone. */
export const ADDIS_ABABA_TIME_ZONE = "Africa/Addis_Ababa";

/** Short label shown next to times in ADDIS_ABABA_TIME_ZONE. */
export const ADDIS_ABABA_ZONE_LABEL = "EAT";

/** Intl locales per language: Gregorian dates either way, with Amharic month and day names in Amharic. */
const INTL_LOCALES: Record<Locale, string> = { en: "en-US", am: "am-ET" };

/**
 * Formats an amount stored as integer santim (1 ETB = 100 santim) for display.
 * Whole amounts drop the decimals: 15000 -> "150 ETB", 15050 -> "150.50 ETB".
 */
export function formatEtb(santim: number, locale: Locale = DEFAULT_LOCALE): string {
  if (!Number.isInteger(santim) || santim < 0) {
    throw new RangeError(`Expected a non-negative whole number of santim, got ${santim}`);
  }
  if (santim === 0) return locale === "am" ? "ነጻ" : "Free";
  const hasCents = santim % 100 !== 0;
  const birr = new Intl.NumberFormat(INTL_LOCALES[locale], {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(santim / 100);
  return locale === "am" ? `${birr} ብር` : `${birr} ETB`;
}

/** "4:00 PM" in Addis Ababa time. */
export function formatTime(iso: string, locale: Locale = DEFAULT_LOCALE, timeZone = ADDIS_ABABA_TIME_ZONE): string {
  return new Intl.DateTimeFormat(INTL_LOCALES[locale], {
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  }).format(new Date(iso));
}

/** "4:00 – 5:30 PM" style range for an event that starts at `iso` and lasts `minutes`. */
export function formatTimeRange(
  iso: string,
  minutes: number,
  locale: Locale = DEFAULT_LOCALE,
  timeZone = ADDIS_ABABA_TIME_ZONE,
): string {
  const start = new Date(iso);
  const end = new Date(start.getTime() + minutes * 60_000);
  return new Intl.DateTimeFormat(INTL_LOCALES[locale], {
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  }).formatRange(start, end);
}

/** "Saturday" in Addis Ababa time. */
export function formatWeekday(iso: string, locale: Locale = DEFAULT_LOCALE, timeZone = ADDIS_ABABA_TIME_ZONE): string {
  return new Intl.DateTimeFormat(INTL_LOCALES[locale], { weekday: "long", timeZone }).format(new Date(iso));
}

/** "Tuesday" for 2, counting from Monday as 1. */
export function weekdayName(weekday: number, locale: Locale = DEFAULT_LOCALE, width: "long" | "short" = "long"): string {
  // January 1, 2024 was a Monday.
  return new Intl.DateTimeFormat(INTL_LOCALES[locale], { weekday: width, timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, weekday)));
}

/** "Monday, Tuesday, and Friday". */
export function formatList(words: string[], locale: Locale = DEFAULT_LOCALE): string {
  return new Intl.ListFormat(INTL_LOCALES[locale], { type: "conjunction" }).format(words);
}

/** "Sat" in Addis Ababa time. */
export function formatShortWeekday(iso: string, locale: Locale = DEFAULT_LOCALE, timeZone = ADDIS_ABABA_TIME_ZONE): string {
  return new Intl.DateTimeFormat(INTL_LOCALES[locale], { weekday: "short", timeZone }).format(new Date(iso));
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
export function formatShortDate(iso: string, locale: Locale = DEFAULT_LOCALE, timeZone = ADDIS_ABABA_TIME_ZONE): string {
  return new Intl.DateTimeFormat(INTL_LOCALES[locale], { weekday: "short", month: "short", day: "numeric", timeZone }).format(
    new Date(iso),
  );
}

/** "December 18, 2026" in Addis Ababa time. */
export function formatLongDate(iso: string, locale: Locale = DEFAULT_LOCALE, timeZone = ADDIS_ABABA_TIME_ZONE): string {
  return new Intl.DateTimeFormat(INTL_LOCALES[locale], { month: "long", day: "numeric", year: "numeric", timeZone }).format(new Date(iso));
}

/** "Dec 18, 2026" for a calendar day written "2026-12-18", such as the day a deal is paid until. */
export function formatDay(day: string, locale: Locale = DEFAULT_LOCALE): string {
  return new Intl.DateTimeFormat(INTL_LOCALES[locale], { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
}

/** "December 2026" in Addis Ababa time. */
export function formatMonthYear(iso: string, locale: Locale = DEFAULT_LOCALE, timeZone = ADDIS_ABABA_TIME_ZONE): string {
  return new Intl.DateTimeFormat(INTL_LOCALES[locale], { month: "long", year: "numeric", timeZone }).format(new Date(iso));
}

/** A whole count with the reader's digit grouping: "1,250". */
export function formatCount(count: number, locale: Locale = DEFAULT_LOCALE): string {
  return new Intl.NumberFormat(INTL_LOCALES[locale], { maximumFractionDigits: 0 }).format(count);
}
