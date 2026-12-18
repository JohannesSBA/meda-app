import { defineCopies } from "@/lib/i18n/copy";
/** How many rows a server-paginated list shows per page (AGENTS.md §10). */
export const PAGE_SIZE = 20;

const pager_copy_en = {
  label: "Pages",
  previous: "Previous page",
  next: "Next page",
  pageOf: (page: number) => `Page ${page}`,
} as const;

/** One page of a list, and whether another page follows it. */
export type Page<T> = {
  items: T[];
  page: number;
  hasNextPage: boolean;
};

/**
 * Reads the `page` search param. Anything that isn't a whole number of 1 or more means page 1,
 * so a hand-edited URL shows the first page instead of an error.
 */
export function parsePage(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  if (raw === undefined || !/^\d{1,6}$/.test(raw)) return 1;
  return Math.max(1, Number(raw));
}

/** LIMIT and OFFSET for `page`. Asks for one extra row so the caller learns whether a next page exists. */
export function pageWindow(page: number, pageSize = PAGE_SIZE): { limit: number; offset: number } {
  if (!Number.isInteger(page) || page < 1) throw new RangeError(`Expected a page of 1 or more, got ${page}`);
  return { limit: pageSize + 1, offset: (page - 1) * pageSize };
}

/** Turns the rows fetched with `pageWindow` into a Page, dropping the extra look-ahead row. */
export function toPage<T>(rows: readonly T[], page: number, pageSize = PAGE_SIZE): Page<T> {
  return { items: rows.slice(0, pageSize), page, hasNextPage: rows.length > pageSize };
}

/** The same words in every language Meda speaks. The Amharic is a draft for a native speaker to check. */
export const PAGER_COPY = defineCopies(pager_copy_en, {
  label: "ገጾች",
  previous: "ያለፈው ገጽ",
  next: "ቀጣይ ገጽ",
  pageOf: (page) => `ገጽ ${page}`,
});
