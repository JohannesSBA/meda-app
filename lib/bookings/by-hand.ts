import { and, eq, isNull } from "drizzle-orm";
import { decideHandBooking, decideHandCancel, type HandBookingRefusal, type HandCancelRefusal } from "@/lib/bookings/hand-rules";
import { recordBookingChange } from "@/lib/bookings/history";
import { lockPartnerEvent, type PartnerEvent } from "@/lib/bookings/partner-event";
import { findBookingById, liveSpotsTaken, type BookingRecord } from "@/lib/bookings/queries";
import { isLiveBooking } from "@/lib/bookings/rules";
import type { Database } from "@/lib/db/client";
import { bookings } from "@/lib/db/schema";
import { saveContact, type ContactInput } from "@/lib/organizations/contacts";
import { isUuid } from "@/lib/uuid";

/**
 * Bookings a partner's team makes by hand (MED-34), for guests who called or walked in. Each change
 * locks the partner, then the event, like every other change to an event's spots, so a booking by
 * hand and one on Meda can't both take the last spot.
 */

type Refusal<Reason> = { ok: false; reason: Reason; spotsLeft?: number };

/** The event, locked. A rented pitch has one booking that is changed with it (lib/bookings/rentals.ts), so it isn't one here. */
async function lockEventWithSpots(tx: Database, request: { eventId: string; actorId: string }): Promise<PartnerEvent | null> {
  const event = await lockPartnerEvent(tx, request);
  return event?.isRental ? null : event;
}

/** The event's booking, when it was made by hand: guests' own bookings are theirs to change. */
async function findHandBooking(tx: Database, { eventId, bookingId }: { eventId: string; bookingId: string }): Promise<BookingRecord | null> {
  const booking = isUuid(bookingId) ? await findBookingById(tx, bookingId) : null;
  return booking?.eventId === eventId && booking.contactId !== null ? booking : null;
}

export type AddHandBookingResult = { ok: true; name: string } | Refusal<HandBookingRefusal | "not-yours" | "already-booked">;

/** Books `spots` for a guest, saving them as one of the partner's own. Confirmed at once. */
export async function addHandBooking(
  db: Database,
  { eventId, actorId, contact, spots, now }: { eventId: string; actorId: string; contact: ContactInput; spots: number; now: Date },
): Promise<AddHandBookingResult> {
  return db.transaction(async (tx) => {
    const event = await lockEventWithSpots(tx, { eventId, actorId });
    if (!event) return { ok: false, reason: "not-yours" };
    const decision = decideHandBooking({ event, taken: await liveSpotsTaken(tx, { eventId, now }), held: 0, spots, now });
    if (!decision.ok) return decision;
    const { id: contactId, name } = await saveContact(tx, { organizationId: event.organizationId, contact, now });
    const confirmed = { spots, status: "confirmed", createdAt: now, updatedAt: now } as const;
    // One row per guest and event: booking again after cancelling uses the cancelled one.
    const saved = await tx
      .insert(bookings)
      .values({ eventId, contactId, ...confirmed })
      .onConflictDoUpdate({ target: [bookings.eventId, bookings.contactId], set: { ...confirmed, cancelledAt: null }, setWhere: eq(bookings.status, "cancelled") })
      .returning({ id: bookings.id });
    if (saved.length === 0) return { ok: false, reason: "already-booked" };
    await recordBookingChange(tx, { bookingId: saved[0].id, action: "booked", actorId, now });
    return { ok: true, name };
  });
}

export type ChangeHandBookingResult = { ok: true } | Refusal<HandBookingRefusal | "not-yours" | "no-booking">;

/** Changes how many spots a booking made by hand holds. */
export async function changeHandBooking(
  db: Database,
  { eventId, bookingId, actorId, spots, now }: { eventId: string; bookingId: string; actorId: string; spots: number; now: Date },
): Promise<ChangeHandBookingResult> {
  return db.transaction(async (tx) => {
    const event = await lockEventWithSpots(tx, { eventId, actorId });
    if (!event) return { ok: false, reason: "not-yours" };
    const booking = await findHandBooking(tx, { eventId, bookingId });
    if (!booking || !isLiveBooking(booking, now)) return { ok: false, reason: "no-booking" };
    const taken = await liveSpotsTaken(tx, { eventId, exceptBookingId: bookingId, now });
    const decision = decideHandBooking({ event, taken, held: booking.spots, spots, now });
    if (!decision.ok) return decision;
    await tx.update(bookings).set({ spots, updatedAt: now }).where(eq(bookings.id, bookingId));
    if (spots !== booking.spots) await recordBookingChange(tx, { bookingId, action: "changed", actorId, was: { spots: booking.spots }, now });
    return { ok: true };
  });
}

export type CancelHandBookingResult = { ok: true } | Refusal<HandCancelRefusal | "not-yours">;

/** Cancels a booking made by hand; its spots go back. Works while the partner is paused. */
export async function cancelHandBooking(
  db: Database,
  { eventId, bookingId, actorId, now }: { eventId: string; bookingId: string; actorId: string; now: Date },
): Promise<CancelHandBookingResult> {
  return db.transaction(async (tx) => {
    const event = await lockEventWithSpots(tx, { eventId, actorId });
    if (!event) return { ok: false, reason: "not-yours" };
    const decision = decideHandCancel({ booking: await findHandBooking(tx, { eventId, bookingId }), event, now });
    if (!decision.ok) return decision;
    // A check-in doesn't lock the event, so it can land between the read above and this.
    const cancelled = await tx
      .update(bookings)
      .set({ status: "cancelled", cancelledAt: now, updatedAt: now })
      .where(and(eq(bookings.id, bookingId), isNull(bookings.checkedInAt)))
      .returning({ id: bookings.id });
    if (cancelled.length === 0) return { ok: false, reason: "checked-in" };
    await recordBookingChange(tx, { bookingId, action: "cancelled", actorId, now });
    return { ok: true };
  });
}
