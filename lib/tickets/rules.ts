import type { BookingStatus } from "@/lib/db/schema";

/**
 * Check-in rules (issue #31). Pure: the host's check-in screen feeds them the booking a code or a
 * name points to.
 */

export type CheckInRefusal = "not-found" | "other-event" | "not-confirmed";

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
export function checkInCounts(guests: readonly { spots: number; checkedInAt: Date | null }[]): { booked: number; arrived: number } {
  return guests.reduce(
    (total, guest) => ({ booked: total.booked + guest.spots, arrived: total.arrived + (guest.checkedInAt ? guest.spots : 0) }),
    { booked: 0, arrived: 0 },
  );
}
