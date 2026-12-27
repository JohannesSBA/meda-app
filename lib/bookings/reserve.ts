import { readFeatureFlag } from "@/lib/feature-flags/queries";
import type { Database } from "@/lib/db/client";
import { decideBooking, decideCancel, type BookingRefusal, type CancelRefusal } from "@/lib/bookings/rules";
import { type BookableEvent, countUnpaidHolds, findBooking, liveSpotsTaken, lockEventForBooking, lockGuest, markBookingCancelled, saveBooking } from "@/lib/bookings/queries";
import { loadEventActor } from "@/lib/events/access";
import { onlinePriceSantim } from "@/lib/events/payment";
import { isMemberOf } from "@/lib/groups/queries";
import type { LimitAnswer } from "@/lib/limits/rules";
import { notify } from "@/lib/notifications/queries";
import { markRefundDue } from "@/lib/payments/queries";
import { isUuid } from "@/lib/uuid";

export type ReserveResult =
  | { ok: true; bookingId: string; status: "confirmed" | "pending"; holdExpiresAt: Date | null; event: BookableEvent; totalSantim: number }
  | { ok: false; reason: BookingRefusal; spotsLeft?: number }
  | { ok: false; reason: "too-many-tries"; waitMinutes: number };

/** Counts a hold against the person's limit at this event (`countHold` in lib/limits/service.ts). */
type CountHold = (tx: Database, hold: { userId: string; eventId: string; now: Date }) => Promise<LimitAnswer>;

/**
 * Books `spots` at the event for the person, all in one transaction: lock the event row, count
 * what others hold, decide (lib/bookings/rules.ts), write. The row lock is what stops two people
 * getting the last spot. Free events, and ones paid to a partner directly, confirm at once and notify the guest; the others hold the
 * spots while the person pays (issue #30), within how many one person may hold (MED-40).
 */
export async function reserveSpots(
  db: Database,
  { eventId, user, spots, now, countHold }: { eventId: string; user: { id: string }; spots: number; now: Date; countHold: CountHold },
): Promise<ReserveResult> {
  if (!user.id) throw new Error("reserveSpots needs the person's id");
  if (!isUuid(eventId)) return { ok: false, reason: "not-found" };
  return db.transaction(async (tx) => {
    const event = await lockEventForBooking(tx, eventId);
    const isPaidOnline = event !== null && onlinePriceSantim(event) > 0;
    const paymentsOff = isPaidOnline && !(await readFeatureFlag(tx, "chapa_payments"));
    const existing = event ? await findBooking(tx, { eventId, userId: user.id }) : null;
    const taken = event ? await liveSpotsTaken(tx, { eventId, exceptBookingId: existing?.id, now }) : 0;
    const isGroupMember = event?.membersOnly && event.groupId ? await isMemberOf(tx, { groupId: event.groupId, userId: user.id }) : false;
    if (isPaidOnline) await lockGuest(tx, user.id);
    const unpaidHolds = isPaidOnline ? await countUnpaidHolds(tx, { userId: user.id, exceptEventId: eventId, now }) : 0;
    const { organizationId } = await loadEventActor(tx, user.id);
    const decision = decideBooking({ event, taken, existing, userId: user.id, organizationId, isGroupMember, paymentsOff, unpaidHolds, spots, now });
    if (!decision.ok) return decision;
    if (!event) throw new Error("decideBooking accepted a booking for a missing event");

    if (decision.status === "pending") {
      const limit = await countHold(tx, { userId: user.id, eventId, now });
      if (!limit.ok) return { ok: false, reason: "too-many-tries", waitMinutes: limit.waitMinutes };
    }

    const bookingId = await saveBooking(tx, {
      eventId,
      userId: user.id,
      spots,
      status: decision.status,
      holdExpiresAt: decision.holdExpiresAt,
      now,
    });
    if (decision.status === "confirmed") await notify(tx, { userId: user.id, kind: "booking_confirmed", eventId });
    return {
      ok: true,
      bookingId,
      status: decision.status,
      holdExpiresAt: decision.holdExpiresAt,
      event,
      totalSantim: event.priceSantim * spots,
    };
  });
}

/**
 * Cancels the person's live booking before the event starts, under the same row lock. Returns the
 * tx_refs of payments now owed back, if the booking was paid for.
 */
export async function cancelSpots(
  db: Database,
  { eventId, userId, now }: { eventId: string; userId: string; now: Date },
): Promise<{ ok: true; refundDue: string[] } | { ok: false; reason: CancelRefusal | "not-found" }> {
  if (!userId) throw new Error("cancelSpots needs the person's id");
  if (!isUuid(eventId)) return { ok: false, reason: "not-found" };
  return db.transaction(async (tx) => {
    const event = await lockEventForBooking(tx, eventId);
    if (!event) return { ok: false, reason: "not-found" };
    const booking = await findBooking(tx, { eventId, userId });
    const decision = decideCancel({ booking, event, now });
    if (!decision.ok) return decision;
    if (!(await markBookingCancelled(tx, { eventId, userId, now }))) return { ok: false, reason: "checked-in" };
    // Paid spots given back are owed back; refunds themselves are a follow-up (issue #30).
    const refundDue = booking ? await markRefundDue(tx, { bookingId: booking.id, now }) : [];
    return { ok: true, refundDue };
  });
}
