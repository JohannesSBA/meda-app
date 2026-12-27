import type { EventSummary } from "@/lib/events/email-facts";
import { readFeatureFlag } from "@/lib/feature-flags/queries";
import { findBooking, findBookingById, liveSpotsTaken, lockEventForBooking } from "@/lib/bookings/queries";
import { isLiveBooking, PENDING_HOLD_MINUTES } from "@/lib/bookings/rules";
import type { Database } from "@/lib/db/client";
import { notify } from "@/lib/notifications/queries";
import type { PaymentGateway } from "@/lib/payments/chapa";
import {
  findOpenCheckout,
  findPaymentByTxRef,
  hasOtherPaidPayment,
  insertPayment,
  saveCheckoutUrl,
  setPaymentStatus,
  confirmPaidBooking,
} from "@/lib/payments/queries";
import { isSettled, isTxRef, judgeTransaction, newTxRef, settledOutcome, settlePaidBooking } from "@/lib/payments/rules";
import { findPayoutAccount } from "@/lib/payouts/queries";
import { chapaSplitValue, feeSantim } from "@/lib/payouts/rules";
import { isUuid } from "@/lib/uuid";

export type Payer = { id: string; name: string; email: string };

export type StartCheckoutResult =
  | { ok: true; checkoutUrl: string; txRef: string }
  | { ok: false; reason: "payments-off" | "no-held-booking" | "host-banned" | "sales-paused" | "in-review" };

/**
 * Starts paying for the person's held booking (issue #30): stores a payment with a new tx_ref,
 * then asks Chapa for a checkout page. A checkout already open for the same spots is reused.
 * `urls` builds the return and callback addresses for a tx_ref.
 *
 * When the host has a payout account that an admin approved for split payouts (issues #59, #83),
 * the checkout is split: Chapa sends the host everything but Meda's fee (`feeBasisPoints`).
 * Otherwise all of it reaches Meda, which pays the host after the event (#82). The fee and any
 * subaccount are stored on the payment, so the host's earnings stay right if the fee changes.
 */
export async function startCheckout(
  db: Database,
  gateway: PaymentGateway,
  {
    payer,
    eventId,
    now,
    urls,
    feeBasisPoints,
  }: {
    payer: Payer;
    eventId: string;
    now: Date;
    urls: (txRef: string) => { returnUrl: string; callbackUrl: string };
    feeBasisPoints: number;
  },
): Promise<StartCheckoutResult> {
  if (!payer.id) throw new Error("startCheckout needs the payer's id");
  if (!isUuid(eventId)) return { ok: false, reason: "no-held-booking" };

  if (!(await readFeatureFlag(db, "chapa_payments"))) return { ok: false, reason: "payments-off" };
  const prepared = await db.transaction(async (tx) => {
    const event = await lockEventForBooking(tx, eventId);
    const booking = event ? await findBooking(tx, { eventId, userId: payer.id }) : null;
    if (!event || !booking || booking.status !== "pending" || !isLiveBooking(booking, now)) return null;
    // An admin banned the host (issue #80): the event takes no new money. The guest can still cancel.
    if (event.hostBanned) return { kind: "host-banned" as const };
    // Guests reported the event (issue #85): no money is taken while an admin looks.
    if (event.salesPausedAt) return { kind: "sales-paused" as const };
    // A red flag sent the event to an admin (issue #86): no money until one clears it.
    if (event.reviewHeldAt) return { kind: "in-review" as const };
    const amountSantim = event.priceSantim * booking.spots;
    if (amountSantim <= 0) throw new Error(`Booking ${booking.id} is pending on a free event`);

    const since = new Date(now.getTime() - PENDING_HOLD_MINUTES * 60_000);
    const open = await findOpenCheckout(tx, { bookingId: booking.id, amountSantim, since });
    if (open?.checkoutUrl) return { kind: "reuse" as const, checkoutUrl: open.checkoutUrl, txRef: open.txRef };

    const payout = event.organizerId ? await findPayoutAccount(tx, event.organizerId) : null;
    const payment = await insertPayment(tx, {
      txRef: newTxRef(),
      payoutSubaccountId: payout?.splitApprovedAt ? payout.chapaSubaccountId : null,
      medaFeeSantim: feeSantim(amountSantim, feeBasisPoints),
      bookingId: booking.id,
      eventId,
      userId: payer.id,
      payerEmail: payer.email,
      amountSantim,
      spots: booking.spots,
      now,
    });
    return { kind: "new" as const, txRef: payment.txRef, amountSantim, event, spots: booking.spots, subaccountId: payment.payoutSubaccountId };
  });

  if (!prepared) return { ok: false, reason: "no-held-booking" };
  if (prepared.kind === "host-banned" || prepared.kind === "sales-paused" || prepared.kind === "in-review") return { ok: false, reason: prepared.kind };
  if (prepared.kind === "reuse") return { ok: true, checkoutUrl: prepared.checkoutUrl, txRef: prepared.txRef };

  const [firstName, ...rest] = payer.name.trim().split(/\s+/);
  try {
    const { checkoutUrl } = await gateway.startCheckout({
      txRef: prepared.txRef,
      amountSantim: prepared.amountSantim,
      email: payer.email,
      firstName: firstName || "Meda",
      lastName: rest.join(" ") || "Guest",
      title: "Meda booking",
      description: `${prepared.spots} spot${prepared.spots === 1 ? "" : "s"} ${prepared.event.title}`,
      ...urls(prepared.txRef),
      ...(prepared.subaccountId ? { split: { subaccountId: prepared.subaccountId, medaShare: chapaSplitValue(feeBasisPoints) } } : {}),
    });
    await saveCheckoutUrl(db, { txRef: prepared.txRef, checkoutUrl, now });
    return { ok: true, checkoutUrl, txRef: prepared.txRef };
  } catch (error) {
    await setPaymentStatus(db, { txRef: prepared.txRef, status: "failed", now });
    throw error;
  }
}

export type ConfirmResult =
  | { outcome: "unknown" }
  | { outcome: "pending" | "failed"; eventId: string | null }
  | {
      outcome: "paid" | "refund_due";
      eventId: string | null;
      txRef: string;
      amountSantim: number;
      userId: string | null;
      payerEmail: string | null;
      bookingId: string | null;
      /** The event, known to the call that settled it. */
      event: EventSummary | null;
      /** True only for the call that settled it, so receipts and alerts go out once. */
      settledNow: boolean;
    };

/**
 * Settles a payment after asking Chapa what happened (issue #30). Called from the return page,
 * the callback and the webhook, in any order and any number of times: the payment row is locked
 * and re-read, so only the first call settles it and the rest just report the result. A settled
 * payment is answered from the database, so `gateway` is only needed for unsettled ones.
 */
export async function confirmPayment(
  db: Database,
  gateway: PaymentGateway | null,
  { txRef, now }: { txRef: string; now: Date },
): Promise<ConfirmResult> {
  if (!isTxRef(txRef)) return { outcome: "unknown" };
  const known = await findPaymentByTxRef(db, txRef);
  if (!known) return { outcome: "unknown" };
  const settled = (row: typeof known, settledNow: boolean, event: EventSummary | null = null): ConfirmResult => ({
    outcome: settledOutcome(row.status),
    eventId: row.eventId,
    txRef: row.txRef,
    amountSantim: row.amountSantim,
    userId: row.userId,
    payerEmail: row.payerEmail,
    bookingId: row.bookingId,
    event,
    settledNow,
  });
  if (isSettled(known.status)) return settled(known, false);

  if (!gateway) throw new Error(`Payment ${txRef} needs verifying but Chapa isn't set up (CHAPA_SECRET_KEY)`);
  // Ask Chapa outside the transaction: never hold row locks over a network call.
  const verified = await gateway.verify(txRef);
  const outcome = judgeTransaction({ txRef, amountSantim: known.amountSantim }, verified);

  return db.transaction(async (tx) => {
    // Event first, then the payment: the order booking, cancelling, account deletion and payout
    // review use, so none of them can deadlock with this (a payment's event never changes). Only
    // a paid outcome needs the event: it decides the booking's spots.
    const event = outcome === "paid" && known.eventId ? await lockEventForBooking(tx, known.eventId) : null;
    const payment = await findPaymentByTxRef(tx, txRef, { lock: true });
    if (!payment) return { outcome: "unknown" };
    if (isSettled(payment.status)) return settled(payment, false);
    if (outcome === "pending") return { outcome: "pending", eventId: payment.eventId };
    if (outcome === "failed") {
      await setPaymentStatus(tx, { txRef, status: "failed", now });
      return { outcome: "failed", eventId: payment.eventId };
    }

    // The event is locked above, before the booking is read, like booking and cancelling do, so a
    // cancel or another guest's booking can't change the spots between this read and the confirm.
    const booking = event && payment.bookingId ? await findBookingById(tx, payment.bookingId) : null;
    let status: "paid" | "refund_due" = "refund_due";
    if (booking && event && booking.eventId === event.id) {
      const [takenByOthers, alreadyPaid] = await Promise.all([
        liveSpotsTaken(tx, { eventId: event.id, exceptBookingId: booking.id, now }),
        hasOtherPaidPayment(tx, { bookingId: booking.id, exceptTxRef: txRef }),
      ]);
      const decision = settlePaidBooking({ booking, event, chargedSpots: payment.spots, chargedSantim: payment.amountSantim, alreadyPaid, takenByOthers, now });
      if (decision === "confirm") {
        await confirmPaidBooking(tx, { bookingId: booking.id, now });
        if (booking.userId) await notify(tx, { userId: booking.userId, kind: "booking_confirmed", eventId: event.id });
        if (event.organizerId) await notify(tx, { userId: event.organizerId, kind: "payment_received", eventId: event.id });
        status = "paid";
      }
    }
    await setPaymentStatus(tx, { txRef, status, chapaReference: verified.reference, now });
    return settled({ ...payment, status }, true, event);
  });
}
