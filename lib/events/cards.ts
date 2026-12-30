import type { EventRow } from "@/lib/db/schema";
import { formatEventCursor, type EventBatch } from "@/lib/events/cursor";

/** What an event card shows. Plain JSON, because later batches reach the browser through a route. */
export type EventCardData = Pick<EventRow, "id" | "title" | "kind" | "venue" | "area" | "durationMinutes" | "priceSantim"> & {
  /** ISO 8601, in UTC. */
  startsAt: string;
  /** The cover picture's address, or null until the event has one. */
  cover: string | null;
  /** People with a confirmed spot; 0 where the list doesn't say. */
  going: number;
};

/** One batch of cards as a list and its route send it: `next` is the `after` param of the following batch. */
export type EventCardBatch = { events: EventCardData[]; next: string | null };

/** Only the fields a card shows: the row also holds things that stay on the server, such as who runs it. */
export function toEventCard(event: EventRow, cover: string | null, going = 0): EventCardData {
  const { id, title, kind, venue, area, durationMinutes, priceSantim } = event;
  return { id, title, kind, venue, area, durationMinutes, priceSantim, startsAt: event.startsAt.toISOString(), cover, going };
}

export function toEventCardBatch({ items, next }: EventBatch<EventRow>, covers: ReadonlyMap<string, string>, going: ReadonlyMap<string, number> = new Map()): EventCardBatch {
  return { events: items.map((event) => toEventCard(event, covers.get(event.id) ?? null, going.get(event.id))), next: next && formatEventCursor(next) };
}
