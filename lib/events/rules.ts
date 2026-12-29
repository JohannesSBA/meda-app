import type { BookingStatus, EventRow } from "@/lib/db/schema";
import type { EventKindName } from "@/lib/events/categories";
import { dayKey, formatWeekday } from "@/lib/format";
import { may, type Access } from "@/lib/organizations/rules";

export type EventListing = {
  id: string;
  title: string;
  /** One of the types in lib/events/categories.ts (issue #47). */
  kind: EventKindName;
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

/** When the event ends: its start plus its duration. */
export function eventEndsAt(event: Pick<EventRow, "startsAt" | "durationMinutes">): Date {
  return new Date(event.startsAt.getTime() + event.durationMinutes * 60_000);
}

/**
 * True once the event has ended at `now`. The one definition of "finished": search hides these,
 * "Your events" lists them last. `finishedSql` in lib/events/queries.ts is its SQL twin.
 */
export function hasFinished(event: Pick<EventRow, "startsAt" | "durationMinutes">, now: Date): boolean {
  return eventEndsAt(event).getTime() <= now.getTime();
}

/** True once the event has started at `now`. From then on nobody can book or cancel (lib/bookings/rules.ts). */
export function hasStarted(event: Pick<EventRow, "startsAt">, now: Date): boolean {
  return event.startsAt.getTime() <= now.getTime();
}

/** Someone acting on an event: their account, and the partner it belongs to, if any (MED-18), with what they may do there. */
export type EventActor = { userId: string; organizationId: string | null; access: Access | null };

/** Whether the event is theirs or their partner's, whatever their role: such an event can't be booked or reported by them. */
export function isOwnEvent(event: Pick<EventRow, "organizerId" | "organizationId">, { userId, organizationId }: Pick<EventActor, "userId" | "organizationId">): boolean {
  if (event.organizationId !== null) return event.organizationId === organizationId;
  return event.organizerId === userId;
}

/**
 * The one rule for who runs an event: its host, or those in the partner it belongs to whose role
 * allows `permission` (MED-64). Everything a host can do asks this: `runEvents` to edit, cancel,
 * message or change pictures, `takeBookings` to see who's coming and check them in. The server gets
 * the actor from `loadEventActor` (lib/events/access.ts).
 */
export function runsEvent(event: Pick<EventRow, "organizerId" | "organizationId">, actor: EventActor, permission: "runEvents" | "takeBookings"): boolean {
  if (!isOwnEvent(event, actor)) return false;
  return event.organizationId === null || (actor.access !== null && may(actor.access, permission));
}

/**
 * The one rule for who may open an event's page (MED-19). Public and link-only events open for
 * anyone; a private one only for those who run it, guests holding spots, and Meda's admins. Guests
 * whose booking ended because the event was cancelled keep the page that says so.
 */
export function canOpenEvent(
  event: Pick<EventRow, "visibility" | "cancelledAt">,
  viewer: { runsIt: boolean; isAdmin: boolean; booking: "live" | "ended" | null },
): boolean {
  if (event.visibility !== "private") return true;
  return viewer.runsIt || viewer.isAdmin || viewer.booking === "live" || (viewer.booking === "ended" && event.cancelledAt !== null);
}

/** The person's part in an event: they host it, or they have a booking for it. */
export type MyEventRole = { kind: "hosting" } | { kind: "booked"; bookingId: string; spots: number; status: Exclude<BookingStatus, "cancelled"> };

export type MyEvent = {
  event: EventRow;
  role: MyEventRole;
  /** True once the event's start time plus its duration has passed. */
  isFinished: boolean;
};

/** Hosting wins when someone has also booked their own event. */
export function myEventRole(
  row: { event: Pick<EventRow, "id" | "organizerId">; bookingId: string | null; spots: number | null; status: BookingStatus | null },
  userId: string,
): MyEventRole {
  if (row.event.organizerId === userId) return { kind: "hosting" };
  if (row.bookingId === null || row.spots === null || row.status === null || row.status === "cancelled") {
    throw new Error(`Event ${row.event.id} matched without a hosting role or a live booking`);
  }
  return { kind: "booked", bookingId: row.bookingId, spots: row.spots, status: row.status };
}

/** Spots still free at an event with `capacity` places when `taken` are held. Never below 0. */
export function spotsLeft(capacity: number, taken: number): number {
  if (!Number.isInteger(capacity) || capacity < 1) throw new RangeError(`Expected a positive capacity, got ${capacity}`);
  if (!Number.isInteger(taken) || taken < 0) throw new RangeError(`Expected a non-negative spot count, got ${taken}`);
  return Math.max(0, capacity - taken);
}

/** What the signed-in visitor can do on an event's page. */
export type EventViewerRole = "host" | "guest" | "visitor";

/** The host manages the event; anyone else signed in can book it; visitors are asked to sign in. */
export function eventViewerRole(event: Pick<EventRow, "organizerId">, userId: string | null): EventViewerRole {
  if (!userId) return "visitor";
  return event.organizerId === userId ? "host" : "guest";
}
