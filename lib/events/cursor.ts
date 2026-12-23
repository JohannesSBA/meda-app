import { isUuid } from "@/lib/uuid";

/**
 * Where a scrolled event list continues: right after this event, in start order. A position rather
 * than a page number, so nothing is skipped or repeated when events finish or appear while someone
 * scrolls. Pure: the list component, the routes and the queries all share it.
 */
export type EventCursor = { startsAt: Date; id: string };

/** The URL param a list continues from. */
export const AFTER_PARAM = "after";

/** How many events load at a time. Divides evenly into the grid's one, two or three columns. */
export const EVENTS_BATCH = 24;

/** Part of a scrolled list, and where the next part starts (null at the end). */
export type EventBatch<T> = { items: T[]; next: EventCursor | null };

export function formatEventCursor({ startsAt, id }: EventCursor): string {
  return `${startsAt.toISOString()}_${id}`;
}

/** Reads the `after` param. Anything malformed starts from the beginning, so a hand-edited URL still shows events. */
export function parseEventCursor(value: string | string[] | null | undefined): EventCursor | null {
  const raw = Array.isArray(value) ? value[0] : value;
  const [, iso, id] = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z)_(.+)$/.exec(raw ?? "") ?? [];
  if (!iso || !isUuid(id)) return null;
  const startsAt = new Date(iso);
  return Number.isNaN(startsAt.getTime()) ? null : { startsAt, id };
}

/** Turns rows fetched with a limit of EVENTS_BATCH + 1 into a batch, dropping the look-ahead row. */
export function toEventBatch<T extends { startsAt: Date; id: string }>(rows: readonly T[]): EventBatch<T> {
  const items = rows.slice(0, EVENTS_BATCH);
  const last = items.at(-1);
  return { items, next: rows.length > EVENTS_BATCH && last ? { startsAt: last.startsAt, id: last.id } : null };
}
