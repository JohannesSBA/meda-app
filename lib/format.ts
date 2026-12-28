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
  return formatBirr(santim, locale);
}

function formatBirr(santim: number, locale: Locale): string {
  const hasCents = santim % 100 !== 0;
  const birr = new Intl.NumberFormat(INTL_LOCALES[locale], {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(santim / 100);
  return locale === "am" ? `${birr} ብር` : `${birr} ETB`;
}

/** A total, not a price: nothing is "0 ETB", never "Free", and less than nothing is "−500 ETB". */
export function formatTotal(santim: number, locale: Locale = DEFAULT_LOCALE): string {
  if (!Number.isInteger(santim)) throw new RangeError(`Expected a whole number of santim, got ${santim}`);
  return santim < 0 ? `−${formatBirr(-santim, locale)}` : formatBirr(santim, locale);
}

/** "4:00 PM" in Addis Ababa time. */
export function formatTime(iso: string, locale: Locale = DEFAULT_LOCALE, timeZone = ADDIS_ABABA_TIME_ZONE): string {
  return new Intl.DateTimeFormat(INTL_LOCALES[locale], {
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  }).format(new Date(iso));
}

/** "8 AM" for a whole hour of the day, 0 to 23, such as beside a day's grid. */
export function formatHour(hour: number, locale: Locale = DEFAULT_LOCALE): string {
  return new Intl.DateTimeFormat(INTL_LOCALES[locale], { hour: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, 1, hour)));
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

/** "Friday, Dec 18" for a day such as "2026-12-18". */
export function formatNamedDay(day: string, locale: Locale = DEFAULT_LOCALE): string {
  return new Intl.DateTimeFormat(INTL_LOCALES[locale], { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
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

/** "Dec" for a day such as "2026-12-18". */
export function formatShortMonth(day: string, locale: Locale = DEFAULT_LOCALE): string {
  return new Intl.DateTimeFormat(INTL_LOCALES[locale], { month: "short", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
}

/** A whole count with the reader's digit grouping: "1,250". */
export function formatCount(count: number, locale: Locale = DEFAULT_LOCALE): string {
  return new Intl.NumberFormat(INTL_LOCALES[locale], { maximumFractionDigits: 0 }).format(count);
}

/** "Dec 21", or "Dec" for a whole month, for a calendar day under a chart. */
export function formatAxisDay(day: string, locale: Locale = DEFAULT_LOCALE, { monthOnly = false } = {}): string {
  return new Intl.DateTimeFormat(INTL_LOCALES[locale], { month: "short", day: monthOnly ? undefined : "numeric", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
}

/** "42%" for 0.42. */
export function formatShare(share: number, locale: Locale = DEFAULT_LOCALE): string {
  return new Intl.NumberFormat(INTL_LOCALES[locale], { style: "percent", maximumFractionDigits: 0 }).format(share);
}

/** "1.5" hours for 90 minutes, with at most one decimal. */
export function formatHours(minutes: number, locale: Locale = DEFAULT_LOCALE): string {
  return new Intl.NumberFormat(INTL_LOCALES[locale], { maximumFractionDigits: 1 }).format(minutes / 60);
}

/** The calendar people in Ethiopia live by: thirteen months, seven or eight years behind the Gregorian one. */
function ethiopianFormat(locale: Locale, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat(INTL_LOCALES[locale], { ...options, calendar: "ethiopic", timeZone: "UTC" });
}

/** "Tahsas 14" for the Gregorian day "2026-12-23". */
export function formatEthiopianDay(day: string, locale: Locale = DEFAULT_LOCALE): string {
  return ethiopianFormat(locale, { month: "long", day: "numeric" }).format(new Date(`${day}T00:00:00Z`));
}

/** The Ethiopian months two Gregorian days span: "Tahsas 2019", "Hedar – Tahsas 2019" or "Nehasse 2018 – Meskerem 2019". */
export function formatEthiopianMonths(from: string, to: string, locale: Locale = DEFAULT_LOCALE): string {
  const format = ethiopianFormat(locale, { month: "long", year: "numeric" });
  // Taken apart because English adds the era, "AM", which reads like a time of day.
  const [first, last] = [from, to].map((day) => {
    const parts = format.formatToParts(new Date(`${day}T00:00:00Z`));
    const part = (type: "month" | "year") => parts.find((found) => found.type === type)?.value ?? "";
    return { month: part("month"), year: part("year") };
  });
  const end = `${last.month} ${last.year}`;
  if (first.year !== last.year) return `${first.month} ${first.year} – ${end}`;
  return first.month === last.month ? end : `${first.month} – ${end}`;
}

/** "Dec 21 – 27, 2026" for the days from one calendar day to another. */
export function formatDayRange(from: string, to: string, locale: Locale = DEFAULT_LOCALE): string {
  return new Intl.DateTimeFormat(INTL_LOCALES[locale], { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).formatRange(
    new Date(`${from}T00:00:00Z`),
    new Date(`${to}T00:00:00Z`),
  );
}
