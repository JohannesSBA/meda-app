import { and, asc, eq, isNull } from "drizzle-orm";
import { findBookingById } from "@/lib/bookings/queries";
import { lockPartnerEvent } from "@/lib/bookings/partner-event";
import { isLiveBooking } from "@/lib/bookings/rules";
import type { Database } from "@/lib/db/client";
import { bookings, directPayments } from "@/lib/db/schema";
import { decideDirectPayment, dueToPartnerSantim, type DirectPaymentInput, type DirectPaymentRefusal, type RecordedPayment } from "@/lib/payments/direct-rules";
import { paidDirectlySantimSql, paidOnlineSql } from "@/lib/payments/direct-sql";
import { isUuid } from "@/lib/uuid";

/**
 * What guests paid a partner directly (MED-35), as its team wrote it down. A booking can be paid in
 * parts (MED-62). An undone payment keeps its row, so there is always a record of who said what.
 */

/** What guests paid for the event before they deleted their account, and their booking with it. The partner still has the money. */
export async function listPaymentsWithoutBooking(db: Database, eventId: string): Promise<RecordedPayment[]> {
  const rows = await db
    .select({ id: directPayments.id, amountSantim: directPayments.amountSantim, method: directPayments.method, createdAt: directPayments.createdAt })
    .from(directPayments)
    .where(and(eq(directPayments.eventId, eventId), isNull(directPayments.bookingId), isNull(directPayments.undoneAt)))
    .orderBy(asc(directPayments.createdAt), asc(directPayments.id));
  return rows.map(({ createdAt, ...payment }) => ({ ...payment, paidAt: createdAt.toISOString() }));
}

export type MarkPaidResult = { ok: true } | { ok: false; reason: DirectPaymentRefusal | "not-yours" };

/** Records that a guest paid the partner. Works after the event too, since some pay late. */
export async function markPaidDirectly(
  db: Database,
  { eventId, bookingId, actorId, payment, now }: { eventId: string; bookingId: string; actorId: string; payment: DirectPaymentInput; now: Date },
): Promise<MarkPaidResult> {
  return db.transaction(async (tx) => {
    const event = await lockPartnerEvent(tx, { eventId, actorId });
    if (!event) return { ok: false, reason: "not-yours" };
    const booking = isUuid(bookingId) ? await findBookingById(tx, bookingId) : null;
    if (booking?.eventId !== eventId) return { ok: false, reason: "no-booking" };
    // The event's lock keeps a second payment out until this one is saved, so together they never pass the price.
    const [state] = await tx.select({ paidSantim: paidDirectlySantimSql, isPaidOnline: paidOnlineSql }).from(bookings).where(eq(bookings.id, bookingId));
    const decision = decideDirectPayment({ isLive: isLiveBooking(booking, now), dueSantim: dueToPartnerSantim(event, booking), ...state, amountSantim: payment.amountSantim });
    if (!decision.ok) return decision;
    await tx.insert(directPayments).values({ eventId, bookingId, ...payment, recordedBy: actorId, createdAt: now });
    return { ok: true };
  });
}

export type UndoPaidResult = { ok: true } | { ok: false; reason: "not-yours" | "already-undone" };

/** Takes back a recorded payment: a mistake, or money the partner gave back. Works on a cancelled booking too. */
export async function undoPaidDirectly(
  db: Database,
  { eventId, paymentId, actorId, now }: { eventId: string; paymentId: string; actorId: string; now: Date },
): Promise<UndoPaidResult> {
  return db.transaction(async (tx) => {
    if (!isUuid(paymentId) || !(await lockPartnerEvent(tx, { eventId, actorId }))) return { ok: false, reason: "not-yours" };
    const undone = await tx
      .update(directPayments)
      .set({ undoneAt: now, undoneBy: actorId })
      .where(and(eq(directPayments.id, paymentId), eq(directPayments.eventId, eventId), isNull(directPayments.undoneAt)))
      .returning({ id: directPayments.id });
    return undone.length > 0 ? { ok: true } : { ok: false, reason: "already-undone" };
  });
}
