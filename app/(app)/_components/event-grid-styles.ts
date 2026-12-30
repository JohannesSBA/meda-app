/**
 * Grids of event cards: across the page, or beside a column about a person. Outside event-grid.tsx
 * because server components need the strings, and a client file only gives them references.
 */
export const EVENT_GRIDS = {
  page: "grid grid-cols-1 gap-x-6 gap-y-5 sm:gap-y-10 sm:grid-cols-2 lg:grid-cols-3",
  beside: "grid grid-cols-1 gap-x-6 gap-y-5 sm:gap-y-10 sm:grid-cols-2 xl:grid-cols-3",
} as const;
export type EventGridColumns = keyof typeof EVENT_GRIDS;
