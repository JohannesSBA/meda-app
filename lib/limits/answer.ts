import { defineCopies } from "@/lib/i18n/copy";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/locales";

const en = {
  tooManyTries: (minutes: number) => `Too many tries. Wait ${minutes} ${minutes === 1 ? "minute" : "minutes"}, then try again.`,
};
const am: typeof en = {
  tooManyTries: (minutes) => `በጣም ብዙ ሙከራ። ${minutes} ደቂቃ ቆይተው እንደገና ይሞክሩ።`,
};
const COPY = defineCopies(en, am);

/** What Meda says whenever a limit is reached. */
export function tooManyTriesMessage(waitMinutes: number, locale: Locale = DEFAULT_LOCALE): string {
  return COPY[locale].tooManyTries(waitMinutes);
}

/** The same answer from a route handler. */
export function tooManyTriesResponse(waitMinutes: number, locale: Locale = DEFAULT_LOCALE): Response {
  return Response.json({ error: tooManyTriesMessage(waitMinutes, locale) }, { status: 429, headers: { "Retry-After": String(waitMinutes * 60), "Cache-Control": "no-store" } });
}
