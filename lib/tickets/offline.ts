import type { Locale } from "@/lib/i18n/locales";
import { KEEP_UNSENT_MS, type Arrival } from "@/lib/tickets/arrivals";
import { splitTicketCode } from "@/lib/tickets/rules";
import type { TicketCardData } from "@/lib/tickets/ticket-card";

/** Checking guests in on a phone without internet (MED-91). Pure: `door-store.ts` keeps the data, the check-in desk shows it. */

/** A guest as the check-in screen knows them. `hash` stands for their ticket (`ticketHash` in codes.ts). */
export type DoorGuest = { bookingId: string; name: string | null; spots: number; hash: string; checkedInAt: string | null };

/** `owner` is the account that was signed in, and `endsAt` when the event ends, in milliseconds. */
type Saved = { owner: string; locale: Locale; endsAt: number };

/** The guest list of one event, as it was at `savedAt`. `path` is the check-in screen it came from. */
export type SavedList = Saved & { eventId: string; path: string; title: string; savedAt: number; guests: DoorGuest[] };

export type SavedTicket = Saved & { ticket: TicketCardData };

/** A guest let in and not yet sent. `at` is by the phone's clock, which only the phone compares with. */
export type UnsentArrival = { id: string; eventId: string; at: number; endsAt: number; ticket: Arrival["ticket"] };

const HOUR_MS = 60 * 60 * 1000;
/** Games run late, so a list or ticket stays a while after its event. */
const KEEP_AFTER_EVENT_MS = 6 * HOUR_MS;

/** Whether a phone still needs a saved list or ticket: until its event is over and everyone let in is sent, or a week has gone by. */
export function isStillNeeded({ endsAt }: { endsAt: number }, hasUnsent: boolean, now: number): boolean {
  return now < endsAt + (hasUnsent ? KEEP_UNSENT_MS : KEEP_AFTER_EVENT_MS);
}

/** What the phone can tell about a ticket by itself. `unsure` looks like a ticket, but isn't on the list: booked late, or not for this event. */
export type DoorDecision = { kind: "in"; guest: DoorGuest } | { kind: "already"; name: string | null; at: string } | { kind: "unsure" } | { kind: "bad" };

/**
 * Decides on a ticket from the saved list alone. `hash` is the scanned code's hash. `letIn` are the
 * tickets staff let in though they weren't on the list, so none of those gets in twice either.
 */
export function decideAtDoor(
  ticket: { bookingId: string } | { code: string; hash: string },
  { guests, letIn }: { guests: readonly DoorGuest[]; letIn: readonly UnsentArrival[] },
): DoorDecision {
  const guest = guests.find((one) => ("code" in ticket ? one.hash === ticket.hash : one.bookingId === ticket.bookingId));
  if (guest) return guest.checkedInAt ? { kind: "already", name: guest.name, at: guest.checkedInAt } : { kind: "in", guest };
  const parts = "code" in ticket ? splitTicketCode(ticket.code) : null;
  // A booking on the list whose code doesn't match has a made-up signature.
  if (!parts || guests.some((one) => one.bookingId === parts.bookingId)) return { kind: "bad" };
  const before = letIn.find((one) => "code" in one.ticket && splitTicketCode(one.ticket.code)?.bookingId === parts.bookingId);
  return before ? { kind: "already", name: null, at: new Date(before.at).toISOString() } : { kind: "unsure" };
}

/** The list with everyone in `arrivedAt` (booking id to time) marked as in. A time already there is kept. */
export function withArrivals(guests: readonly DoorGuest[], arrivedAt: ReadonlyMap<string, string>): DoorGuest[] {
  return guests.map((guest) => ({ ...guest, checkedInAt: guest.checkedInAt ?? arrivedAt.get(guest.bookingId) ?? null }));
}

/** The browser's twin of `ticketHash` in codes.ts. */
export async function hashTicketCode(code: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code.trim()));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
