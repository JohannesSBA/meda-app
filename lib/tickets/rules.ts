import type { BookingStatus } from "@/lib/db/schema";

/**
 * Check-in rules (issue #31). Pure: the host's check-in screen feeds them the booking a code or a
 * name points to.
 */

export type CheckInRefusal = "not-found" | "other-event" | "not-confirmed";

/** What can turn out to be wrong with a guest who was let in while the phone had no internet (MED-91). */
export const CHECK_IN_PROBLEMS = ["already-in", "not-found", "other-event", "not-confirmed", "bad-code"] as const;
export type CheckInProblem = (typeof CHECK_IN_PROBLEMS)[number];

export type CheckInDecision =
  | { ok: true; alreadyAt: Date | null }
  | { ok: false; reason: CheckInRefusal };

/**
 * Whether the booking can be checked in at `eventId`: it must exist, be for this event and be
 * confirmed (paid, or free). Checking in twice is fine and says when it first happened, so a
 * screenshot of someone else's ticket shows up as already used.
 */
export function decideCheckIn(
  booking: { eventId: string; status: BookingStatus; checkedInAt: Date | null } | null,
  eventId: string,
): CheckInDecision {
  if (!booking) return { ok: false, reason: "not-found" };
  if (booking.eventId !== eventId) return { ok: false, reason: "other-event" };
  if (booking.status !== "confirmed") return { ok: false, reason: "not-confirmed" };
  return { ok: true, alreadyAt: booking.checkedInAt };
}

/** Spots booked and spots arrived, for the check-in screen's counter. */
export function checkInCounts(guests: readonly { spots: number; checkedInAt: Date | string | null }[]): { booked: number; arrived: number } {
  return guests.reduce(
    (total, guest) => ({ booked: total.booked + guest.spots, arrived: total.arrived + (guest.checkedInAt ? guest.spots : 0) }),
    { booked: 0, arrived: 0 },
  );
}

/** The two parts of a ticket code: the booking it names and the signature that proves Meda made it. Null when `code` isn't shaped like one. */
export function splitTicketCode(code: string): { bookingId: string; signature: string } | null {
  const match = /^T1\.([0-9a-f]{8})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{12})\.([A-Za-z0-9_-]{22})$/.exec(code.trim());
  return match && { bookingId: match.slice(1, 6).join("-"), signature: match[6] };
}
