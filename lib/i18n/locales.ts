/**
 * The languages Meda speaks and how a visitor's choice is remembered. Client components import
 * this, so it must stay free of server-only code (the cookie is read in `./server.ts`).
 */
export const LOCALES = ["en", "am"] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "en";

/** Holds the visitor's choice for a year; set by the language switch. */
export const LOCALE_COOKIE = "meda_locale";
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/** Each language's name in its own script, so a reader finds theirs whatever is showing. */
export const LOCALE_NAMES: Record<Locale, string> = { en: "English", am: "አማርኛ" };

/** Short forms for the phone header, where the full names don't fit beside search. */
export const LOCALE_SHORT_NAMES: Record<Locale, string> = { en: "EN", am: "አማ" };

/** BCP 47 tag for the `lang` attribute and for Intl formatting. */
export const LOCALE_TAGS: Record<Locale, string> = { en: "en", am: "am-ET" };

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

/**
 * Picks the visitor's language from an Accept-Language header ("am-ET,am;q=0.9,en;q=0.8"):
 * the supported language with the highest weight, or English when none is listed.
 */
export function localeFromAcceptLanguage(header: string | null | undefined): Locale {
  if (!header) return DEFAULT_LOCALE;
  let best: { locale: Locale; weight: number } | null = null;
  for (const part of header.split(",")) {
    const [range, ...params] = part.trim().split(";");
    const base = range.trim().toLowerCase().split("-")[0];
    if (!isLocale(base)) continue;
    const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
    const weight = q ? Number(q.slice(2)) : 1;
    if (!Number.isFinite(weight) || weight <= 0) continue;
    if (!best || weight > best.weight) best = { locale: base, weight };
  }
  return best?.locale ?? DEFAULT_LOCALE;
}
