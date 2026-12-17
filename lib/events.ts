import { dayKey, formatWeekday } from "@/lib/format";

export type EventKind = "Pickup game" | "League match" | "Tournament" | "Training";

export type EventListing = {
  id: string;
  title: string;
  kind: EventKind;
  venue: string;
  area: string;
  /** Start time in UTC, ISO 8601. */
  startsAt: string;
  durationMinutes: number;
  /** Price per spot in santim (1 ETB = 100 santim). 0 means free. */
  priceSantim: number;
  capacity: number;
  spotsLeft: number;
};

export type EventDay = {
  key: string;
  weekday: string;
  events: EventListing[];
};

export function sortByStart(events: readonly EventListing[]): EventListing[] {
  return [...events].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
}

/** Groups events by their Addis Ababa calendar day, earliest day and time first. */
export function groupEventsByDay(events: readonly EventListing[]): EventDay[] {
  const days = new Map<string, EventDay>();
  for (const event of sortByStart(events)) {
    const key = dayKey(event.startsAt);
    const day = days.get(key) ?? { key, weekday: formatWeekday(event.startsAt), events: [] };
    day.events.push(event);
    days.set(key, day);
  }
  return [...days.values()];
}

export function isSoldOut(event: Pick<EventListing, "spotsLeft">): boolean {
  return event.spotsLeft <= 0;
}

/** Most spots one person can book at once. */
export const MAX_SPOTS_PER_BOOKING = 6;

/** Keeps a requested spot count between 1 and what can actually be booked. */
export function clampSpots(requested: number, spotsLeft: number): number {
  const limit = Math.min(spotsLeft, MAX_SPOTS_PER_BOOKING);
  if (limit < 1) return 0;
  if (Number.isNaN(requested)) return 1;
  return Math.min(Math.max(Math.trunc(requested), 1), limit);
}

/** Total in santim for `spots` places at `priceSantim` each. */
export function bookingTotalSantim(priceSantim: number, spots: number): number {
  return priceSantim * spots;
}
