import type { BookingStatus, EventRow } from "@/lib/db/schema";
import { onlinePriceSantim } from "@/lib/events/payment";
import { hasStarted, isOwnEvent, MAX_SPOTS_PER_BOOKING } from "@/lib/events/rules";
import { MAX_UNPAID_HOLDS } from "@/lib/limits/rules";

/**
 * Booking rules (issue #29). Pure: the transaction in lib/bookings/reserve.ts feeds them what it
 * read under the event's row lock and writes what they decide.
 */

/** How long a paid booking holds its spots while the person pays with Chapa. */
export const PENDING_HOLD_MINUTES = 15;

export type BookingState = { status: BookingStatus; holdExpiresAt: Date | null };

/**
 * True when the booking holds spots at `now`: confirmed, or pending and still inside its hold.
 * Pending rows from before holds existed (no expiry) keep holding. `liveBookingSql` in
 * lib/bookings/queries.ts is the SQL twin; a test checks they agree.
 */
export function isLiveBooking(booking: BookingState, now: Date): boolean {
  if (booking.status === "confirmed") return true;
  if (booking.status !== "pending") return false;
  return booking.holdExpiresAt === null || booking.holdExpiresAt.getTime() > now.getTime();
}

/** The booking's status as people see it: a lapsed hold no longer holds spots, so it reads as cancelled. */
export function bookingStatus(booking: BookingState, now: Date): BookingStatus {
  return isLiveBooking(booking, now) ? booking.status : "cancelled";
}

export type BookingRefusal =
  | "payments-off"
  | "not-found"
  | "cancelled"
  | "members-only"
  | "started"
  | "host"
  | "already-booked"
  | "invalid-spots"
  | "not-enough-spots"
  | "sales-paused"
  | "partner-paused"
  | "in-review"
  | "too-many-holds";

export type BookingDecision =
  | { ok: true; status: "confirmed" | "pending"; holdExpiresAt: Date | null }
  | { ok: false; reason: BookingRefusal; spotsLeft?: number };

/**
 * Whether `userId` may take `spots` at the event, and in what state. `taken` is the spots other
 * people's live bookings hold (read under the event's row lock). Free events, and ones paid
 * to a partner directly (MED-35), confirm at once; the others hold the spots for PENDING_HOLD_MINUTES while the person pays.
 */
export function decideBooking({
  event,
  taken,
  existing,
  userId,
  organizationId = null,
  isGroupMember = false,
  paymentsOff = false,
  unpaidHolds = 0,
  spots,
  now,
}: {
  event: (Pick<EventRow, "organizerId" | "organizationId" | "startsAt" | "priceSantim" | "payment" | "capacity" | "cancelledAt" | "membersOnly" | "visibility"> & { hostBanned?: boolean; partnerPaused?: boolean; salesPausedAt?: Date | null; reviewHeldAt?: Date | null }) | null;
  taken: number;
  existing: BookingState | null;
  userId: string;
  /** The partner the person belongs to, if any (MED-18). */
  organizationId?: string | null;
  /** Whether the person belongs to the event's group; only asked about for members-only games. */
  isGroupMember?: boolean;
  /** Whether the event is paid online while paying on Meda is turned off (`chapa_payments`). */
  paymentsOff?: boolean;
  /** Paid bookings the person holds at other events without having paid (MED-40). */
  unpaidHolds?: number;
  spots: number;
  now: Date;
}): BookingDecision {
  if (!userId) throw new Error("decideBooking needs the person's id");
  if (!event || event.hostBanned) return { ok: false, reason: "not-found" };
  const isTheirs = isOwnEvent(event, { userId, organizationId });
  const isBooked = existing !== null && isLiveBooking(existing, now);
  // A private event (MED-19) takes no bookings on Meda, and outsiders aren't told it exists.
  if (event.visibility === "private" && !isTheirs && !isBooked) return { ok: false, reason: "not-found" };
  if (paymentsOff) return { ok: false, reason: "payments-off" };
  if (event.cancelledAt !== null) return { ok: false, reason: "cancelled" };
  if (hasStarted(event, now)) return { ok: false, reason: "started" };
  if (isTheirs) return { ok: false, reason: "host" };
  // Guests reported the event (issue #85): no new spots until an admin looks.
  if (event.salesPausedAt) return { ok: false, reason: "sales-paused" };
  // A red flag sent the event to an admin (issue #86): it isn't on sale until one clears it.
  if (event.reviewHeldAt) return { ok: false, reason: "in-review" };
  // An admin paused the partner (MED-18): guests who booked keep their spots, but nobody new can.
  if (event.partnerPaused) return { ok: false, reason: "partner-paused" };
  if (event.membersOnly && !isGroupMember) return { ok: false, reason: "members-only" };
  if (isBooked) return { ok: false, reason: "already-booked" };
  if (!Number.isInteger(spots) || spots < 1 || spots > MAX_SPOTS_PER_BOOKING) return { ok: false, reason: "invalid-spots" };
  const left = Math.max(0, event.capacity - taken);
  if (spots > left) return { ok: false, reason: "not-enough-spots", spotsLeft: left };
  if (onlinePriceSantim(event) === 0) return { ok: true, status: "confirmed", holdExpiresAt: null };
  if (unpaidHolds >= MAX_UNPAID_HOLDS) return { ok: false, reason: "too-many-holds" };
  return { ok: true, status: "pending", holdExpiresAt: new Date(now.getTime() + PENDING_HOLD_MINUTES * 60_000) };
}

export type CancelRefusal = "no-booking" | "started" | "checked-in";

/** A live booking can be cancelled until the event starts; its spots go back. */
export function decideCancel({
  booking,
  event,
  now,
}: {
  booking: BookingState | null;
  event: Pick<EventRow, "startsAt">;
  now: Date;
}): { ok: true } | { ok: false; reason: CancelRefusal } {
  if (!booking || !isLiveBooking(booking, now)) return { ok: false, reason: "no-booking" };
  if (hasStarted(event, now)) return { ok: false, reason: "started" };
  return { ok: true };
}
