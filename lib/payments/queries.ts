import { and, desc, eq, gt, inArray, ne } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { bookings, payments, type PaymentRow } from "@/lib/db/schema";
import type { PaymentStatus } from "@/lib/payments/rules";

/** Stores a payment before its checkout starts, so Chapa's answers can always be matched. */
export async function insertPayment(
  db: Database,
  values: {
    txRef: string;
    bookingId: string;
    eventId: string;
    userId: string;
    payerEmail: string;
    amountSantim: number;
    spots: number;
    payoutSubaccountId: string | null;
    medaFeeSantim: number;
    now: Date;
  },
): Promise<PaymentRow> {
  const { now, ...rest } = values;
  const [row] = await db
    .insert(payments)
    .values({ ...rest, createdAt: now, updatedAt: now })
    .returning();
  return row;
}

/** The payment with this tx_ref; `lock` holds its row until the transaction ends. */
export async function findPaymentByTxRef(db: Database, txRef: string, { lock = false } = {}): Promise<PaymentRow | null> {
  const query = db.select().from(payments).where(eq(payments.txRef, txRef));
  const [row] = lock ? await query.for("update") : await query;
  return row ?? null;
}

/**
 * The newest checkout already started for the booking at this amount since `since`, to send the
 * person back to it instead of opening a second one for the same spots.
 */
export async function findOpenCheckout(
  db: Database,
  { bookingId, amountSantim, since }: { bookingId: string; amountSantim: number; since: Date },
): Promise<PaymentRow | null> {
  const [row] = await db
    .select()
    .from(payments)
    .where(
      and(
        eq(payments.bookingId, bookingId),
        eq(payments.amountSantim, amountSantim),
        eq(payments.status, "initialized"),
        gt(payments.createdAt, since),
      ),
    )
    .orderBy(desc(payments.createdAt))
    .limit(1);
  return row?.checkoutUrl ? row : null;
}

export async function saveCheckoutUrl(db: Database, { txRef, checkoutUrl, now }: { txRef: string; checkoutUrl: string; now: Date }) {
  await db.update(payments).set({ checkoutUrl, updatedAt: now }).where(eq(payments.txRef, txRef));
}

/** Records what Chapa's verification decided. */
export async function setPaymentStatus(
  db: Database,
  { txRef, status, chapaReference, now }: { txRef: string; status: PaymentStatus; chapaReference?: string | null; now: Date },
): Promise<void> {
  await db
    .update(payments)
    .set({
      status,
      updatedAt: now,
      ...(status === "initialized" ? {} : { verifiedAt: now }),
      ...(chapaReference ? { chapaReference } : {}),
    })
    .where(eq(payments.txRef, txRef));
}

/** Marks the booking's verified payments as owed back (its spots were given up). Returns their tx_refs. */
export async function markRefundDue(db: Database, { bookingId, now }: { bookingId: string; now: Date }): Promise<string[]> {
  const rows = await db
    .update(payments)
    .set({ status: "refund_due", updatedAt: now })
    .where(and(eq(payments.bookingId, bookingId), eq(payments.status, "paid")))
    .returning({ txRef: payments.txRef });
  return rows.map((row) => row.txRef);
}

/** Confirms a paid booking: it stops being a hold and holds its spots for good. */
export async function confirmPaidBooking(db: Database, { bookingId, now }: { bookingId: string; now: Date }): Promise<void> {
  await db
    .update(bookings)
    .set({ status: "confirmed", holdExpiresAt: null, cancelledAt: null, updatedAt: now })
    .where(and(eq(bookings.id, bookingId), inArray(bookings.status, ["pending", "cancelled"])));
}

/** True when a payment other than `exceptTxRef` already paid for the booking. Call under the event lock. */
export async function hasOtherPaidPayment(
  db: Database,
  { bookingId, exceptTxRef }: { bookingId: string; exceptTxRef: string },
): Promise<boolean> {
  const [row] = await db
    .select({ id: payments.id })
    .from(payments)
    .where(and(eq(payments.bookingId, bookingId), eq(payments.status, "paid"), ne(payments.txRef, exceptTxRef)))
    .limit(1);
  return row !== undefined;
}
