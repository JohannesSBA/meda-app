import { and, asc, eq, isNull, sql, type SQL } from "drizzle-orm";
import { findBookingById } from "@/lib/bookings/queries";
import { lockPartnerEvent } from "@/lib/bookings/partner-event";
import { isLiveBooking } from "@/lib/bookings/rules";
import type { Database } from "@/lib/db/client";
import { bookings, directPayments, events, payments, type DirectPaymentRow } from "@/lib/db/schema";
import { decideDirectPayment, dueToPartnerSantim, type DirectPaymentInput, type DirectPaymentRefusal } from "@/lib/payments/direct-rules";
import { isUuid } from "@/lib/uuid";

/**
 * What guests paid a partner directly (MED-35), as its team wrote it down. An undone payment keeps
 * its row, so there is always a record of who said what. A booking has at most one that isn't undone.
 */

/** Joins `bookings` to its payment that isn't undone. */
export const standingPayment = and(eq(directPayments.bookingId, bookings.id), isNull(directPayments.undoneAt)) as SQL;

/** Whether the booking is paid for: through Chapa, or in full to the partner. Needs `bookings`, `events` and `directPayments` (by `standingPayment`) in the query. */
export const bookingPaidSql = sql<boolean>`(
  exists (select 1 from ${payments} as p where p.booking_id = ${bookings}.id and p.status = 'paid')
  or coalesce(${directPayments.amountSantim} >= ${events.priceSantim}::bigint * ${bookings.spots}, false)
)`;

export type RecordedPayment = Pick<DirectPaymentRow, "id" | "amountSantim" | "method">;

/** What guests paid for the event before they deleted their account, and their booking with it. The partner still has the money. */
export async function listPaymentsWithoutBooking(db: Database, eventId: string): Promise<RecordedPayment[]> {
  return db
    .select({ id: directPayments.id, amountSantim: directPayments.amountSantim, method: directPayments.method })
    .from(directPayments)
    .where(and(eq(directPayments.eventId, eventId), isNull(directPayments.bookingId), isNull(directPayments.undoneAt)))
    .orderBy(asc(directPayments.createdAt), asc(directPayments.id));
}

/** What is paid for the booking in all, through Chapa or to the partner, and not given back. Needs the same joins as `bookingPaidSql`. */
export const bookingPaidSantimSql = sql<number>`(
  coalesce((select sum(p.amount_santim) from ${payments} as p where p.booking_id = ${bookings}.id and p.status = 'paid'), 0)
  + coalesce(${directPayments.amountSantim}, 0)
)`.mapWith(Number);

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
    // The event's lock keeps a second "mark paid" out until this one is saved.
    const [state] = await tx
      .select({ isPaid: sql<boolean>`${directPayments.id} is not null or ${bookingPaidSql}` })
      .from(bookings)
      .innerJoin(events, eq(events.id, bookings.eventId))
      .leftJoin(directPayments, standingPayment)
      .where(eq(bookings.id, bookingId));
    const decision = decideDirectPayment({ isLive: isLiveBooking(booking, now), dueSantim: dueToPartnerSantim(event, booking), isPaid: state.isPaid, amountSantim: payment.amountSantim });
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
