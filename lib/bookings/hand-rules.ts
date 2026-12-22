import { isLiveBooking, type BookingState } from "@/lib/bookings/rules";
import type { EventRow } from "@/lib/db/schema";
import { hasFinished } from "@/lib/events/rules";

/**
 * Rules for bookings a partner's team makes by hand (MED-34). Pure: lib/bookings/by-hand.ts feeds
 * them what it read under the event's lock. Unlike a guest's own booking, these can be made and
 * changed until the event ends, for people who walk in, and have no limit but the event's capacity.
 */

type HandEvent = Pick<EventRow, "startsAt" | "durationMinutes" | "capacity" | "cancelledAt" | "salesPausedAt" | "reviewHeldAt"> & { hostBanned?: boolean; partnerPaused?: boolean };

export type HandBookingRefusal = "cancelled" | "ended" | "paused" | "on-hold" | "invalid-spots" | "not-enough-spots";
export type HandCancelRefusal = "no-booking" | "ended" | "checked-in";

/**
 * Whether the booking may hold `spots`. `held` is what it holds now (0 for a new one) and `taken`
 * what everyone else holds. Taking more spots is what a pause stops; giving some back always works.
 */
export function decideHandBooking({ event, taken, held, spots, now }: { event: HandEvent; taken: number; held: number; spots: number; now: Date }): { ok: true } | { ok: false; reason: HandBookingRefusal; spotsLeft?: number } {
  if (event.cancelledAt !== null) return { ok: false, reason: "cancelled" };
  if (hasFinished(event, now)) return { ok: false, reason: "ended" };
  if (!Number.isInteger(spots) || spots < 1) return { ok: false, reason: "invalid-spots" };
  if (spots <= held) return { ok: true };
  if (event.partnerPaused) return { ok: false, reason: "paused" };
  // Meda stopped the event's bookings (reports, a review, a banned owner): that covers these too.
  if (event.salesPausedAt || event.reviewHeldAt || event.hostBanned) return { ok: false, reason: "on-hold" };
  const left = Math.max(0, event.capacity - taken);
  return spots > left ? { ok: false, reason: "not-enough-spots", spotsLeft: left } : { ok: true };
}

/** Until the event ends, for someone who hasn't arrived. After it, a no-show stays on record. */
export function decideHandCancel({ booking, event, now }: { booking: (BookingState & { checkedInAt: Date | null }) | null; event: Pick<EventRow, "startsAt" | "durationMinutes">; now: Date }): { ok: true } | { ok: false; reason: HandCancelRefusal } {
  if (!booking || !isLiveBooking(booking, now)) return { ok: false, reason: "no-booking" };
  if (hasFinished(event, now)) return { ok: false, reason: "ended" };
  return booking.checkedInAt ? { ok: false, reason: "checked-in" } : { ok: true };
}
