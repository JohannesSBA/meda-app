import { defineCopies } from "@/lib/i18n/copy";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/locales";

const en = {
  minutes: (count: number) => `Too many tries. Wait ${count} ${count === 1 ? "minute" : "minutes"}, then try again.`,
  hours: (count: number) => `Too many tries. Wait ${count} hours, then try again.`,
};
const am: typeof en = {
  minutes: (count) => `በጣም ብዙ ሙከራ። ${count} ደቂቃ ቆይተው እንደገና ይሞክሩ።`,
  hours: (count) => `በጣም ብዙ ሙከራ። ${count} ሰዓት ቆይተው እንደገና ይሞክሩ።`,
};
const COPY = defineCopies(en, am);

/** What Meda says whenever a limit is reached. More than an hour is told in whole hours. */
export function tooManyTriesMessage(waitMinutes: number, locale: Locale = DEFAULT_LOCALE): string {
  return waitMinutes > 60 ? COPY[locale].hours(Math.ceil(waitMinutes / 60)) : COPY[locale].minutes(waitMinutes);
}

/** The same answer from a route handler. */
export function tooManyTriesResponse(waitMinutes: number, locale: Locale = DEFAULT_LOCALE): Response {
  return Response.json({ error: tooManyTriesMessage(waitMinutes, locale) }, { status: 429, headers: { "Retry-After": String(waitMinutes * 60), "Cache-Control": "no-store" } });
}
