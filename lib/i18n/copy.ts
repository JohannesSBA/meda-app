import type { Locale } from "@/lib/i18n/locales";

/**
 * The shape a translation must have: the same keys as the English copy, with any string in place
 * of each English string and the same arguments for each function. A missing or misspelled key
 * fails type-checking, so no screen can quietly fall back to English.
 */
export type Translation<T> = T extends string
  ? string
  : T extends (...args: infer A) => infer R
    ? (...args: A) => Translation<R>
    : T extends object
      ? { readonly [K in keyof T]: Translation<T[K]> }
      : T;

/** One area's words in every language, looked up with the reader's locale. */
export type Copies<T> = Readonly<Record<Locale, Translation<T>>>;

/** Pairs an area's English copy with its Amharic translation. */
export function defineCopies<T>(en: T, am: Translation<T>): Copies<T> {
  return { en: en as Translation<T>, am };
}
