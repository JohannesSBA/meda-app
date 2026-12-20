import { isLiveBooking, type BookingState } from "@/lib/bookings/rules";

/**
 * Payment rules (issue #30). Pure: no Chapa, no database. A booking counts as paid only after
 * Meda has verified the transaction with Chapa itself (AGENTS.md §10, Payments).
 */

export const PAYMENT_STATUSES = ["initialized", "paid", "failed", "refund_due", "refund_pending", "refunded"] as const;
/**
 * - `initialized`: checkout started, nothing verified yet.
 * - `paid`: Chapa verified it and the booking is confirmed.
 * - `failed`: Chapa says it failed (or its amount didn't match); the person can try again.
 * - `refund_due`: Chapa verified the money but Meda owes it back (the spots were gone, the guest
 *   cancelled, or the host cancelled the event). The owner is alerted and it shows on the admin
 *   refunds page (issue #58).
 * - `refund_pending`: an admin asked Chapa to refund it; Chapa hasn't said it's done yet.
 * - `refunded`: the money went back, through Chapa or by hand (`refund_method`).
 */
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const PAYMENT_CURRENCY = "ETB";

/** Prefix of every Meda tx_ref, so they are easy to find in Chapa's dashboard. */
export const TX_REF_PREFIX = "meda-";
const TX_REF_PATTERN = /^meda-[0-9a-f]{32}$/;

/** A new unguessable tx_ref: "meda-" and 32 hex characters (letters, digits and a hyphen are all Chapa allows). */
export function newTxRef(randomUuid: () => string = () => crypto.randomUUID()): string {
  return `${TX_REF_PREFIX}${randomUuid().replaceAll("-", "")}`;
}

/** True for something shaped like a tx_ref Meda made. Anything else is refused before any lookup. */
export function isTxRef(value: unknown): value is string {
  return typeof value === "string" && TX_REF_PATTERN.test(value);
}

/** Santim as the decimal ETB string Chapa expects ("150.00"). */
export function santimToChapaAmount(santim: number): string {
  if (!Number.isInteger(santim) || santim <= 0) throw new RangeError(`Expected a positive santim amount, got ${santim}`);
  return `${Math.trunc(santim / 100)}.${String(santim % 100).padStart(2, "0")}`;
}

/** Chapa's amount (a number or a decimal string, in ETB) as santim, or null when it isn't one. */
export function chapaAmountToSantim(amount: unknown): number | null {
  const value = typeof amount === "number" ? amount : typeof amount === "string" ? Number(amount) : Number.NaN;
  if (!Number.isFinite(value) || value < 0) return null;
  return Math.round(value * 100);
}

/**
 * Statuses Chapa's answer can no longer change: the payment was confirmed, or its money is owed
 * back or already on its way back. Callbacks, webhooks and the return page leave these alone, so
 * a replay can't undo a refund or confirm a booking again.
 */
export function isSettled(status: PaymentStatus): boolean {
  return status !== "initialized" && status !== "failed";
}

/** How a settled payment reads to the guest: confirmed, or money back (owed, on its way, or done). */
export function settledOutcome(status: PaymentStatus): "paid" | "refund_due" {
  if (!isSettled(status)) throw new Error(`Payment status ${status} isn't settled`);
  return status === "paid" ? "paid" : "refund_due";
}

/** Payments an admin still has to act on: owed, or sent to Chapa and not yet done. */
export const OPEN_REFUND_STATUSES = ["refund_due", "refund_pending"] as const satisfies readonly PaymentStatus[];

export const REFUND_METHODS = ["chapa", "manual"] as const;
export type RefundMethod = (typeof REFUND_METHODS)[number];

/**
 * Chapa's refund statuses (https://developer.chapa.co/refund) reduced to what Meda does next:
 * `refunded` is done, `reversed` means the money went back to Meda's Chapa balance instead of to
 * the guest (so it is owed again), and anything else (`initiated`, `processing`, unknown) waits.
 */
export function refundOutcome(chapaStatus: unknown): "refunded" | "reversed" | "pending" {
  if (chapaStatus === "refunded") return "refunded";
  if (chapaStatus === "reversed") return "reversed";
  return "pending";
}

/** What an admin's refund action led to, for the refunds page to say (lib/admin-refunds-copy.ts). */
export const REFUND_NOTICES = ["sent", "refunded", "waiting", "owed-again", "not-owed", "no-reference", "chapa-refused", "unconfirmed", "retry-refused", "payments-off"] as const;
export type RefundNotice = (typeof REFUND_NOTICES)[number];

/** The notice named in the page's `?notice=`, or null for anything else. */
export function parseRefundNotice(value: unknown): RefundNotice | null {
  return (REFUND_NOTICES as readonly unknown[]).includes(value) ? (value as RefundNotice) : null;
}

/** What Chapa's verify endpoint told us, reduced to what Meda needs. */
export type VerifiedTransaction = {
  status: "success" | "failed" | "pending";
  txRef: string;
  amountSantim: number | null;
  currency: string | null;
  reference: string | null;
};

export type PaymentOutcome = "paid" | "failed" | "pending";

/**
 * Whether a verified transaction pays for the payment Meda started: it must have succeeded, be
 * for the same tx_ref, and be for at least the expected amount in ETB. Anything else is failed
 * (or still pending), never paid.
 */
export function judgeTransaction(
  expected: { txRef: string; amountSantim: number },
  verified: VerifiedTransaction,
): PaymentOutcome {
  if (verified.txRef !== expected.txRef) return "failed";
  if (verified.status === "pending") return "pending";
  if (verified.status !== "success") return "failed";
  if (verified.currency !== PAYMENT_CURRENCY) return "failed";
  if (verified.amountSantim === null || verified.amountSantim < expected.amountSantim) return "failed";
  return "paid";
}

/**
 * What to do with a booking once Chapa has verified its payment. The money is owed back when
 * another payment already paid for the booking, when the booking now holds a different number of
 * spots than this payment charged for (the guest rebooked after an old checkout), when the spots
 * no longer fit beside everyone else's live bookings, or when the hold lapsed and the event has
 * started, or when an admin banned the host while the guest was paying. Otherwise the booking is
 * confirmed.
 *
 * Capacity is always checked, even for a booking that still looks held: `now` is read before
 * Chapa is asked, so a hold can lapse, and its spots go to someone else, while verification runs.
 * An older `now` only counts more bookings as live, so it can refund too eagerly but never overbook.
 */
export function settlePaidBooking({
  booking,
  event,
  chargedSpots,
  chargedSantim,
  alreadyPaid,
  takenByOthers,
  now,
}: {
  booking: BookingState & { spots: number };
  event: {
    capacity: number;
    startsAt: Date;
    cancelledAt: Date | null;
    priceSantim: number;
    /** An admin banned the host: their events take no new money. */
    hostBanned?: boolean;
    /** Guests reported the event (issue #85): it takes no new money until an admin clears it. */
    salesPausedAt?: Date | null;
    /** A red flag sent the event to an admin (issue #86): no new money until one clears it. */
    reviewHeldAt?: Date | null;
  };
  chargedSpots: number;
  /** What this payment charged, in santim. */
  chargedSantim: number;
  alreadyPaid: boolean;
  takenByOthers: number;
  now: Date;
}): "confirm" | "refund_due" {
  // The host cancelled the event while the guest was paying: there is nothing to confirm.
  if (event.cancelledAt !== null) return "refund_due";
  // An admin banned the host: the money goes back rather than to a host Meda stopped trusting.
  if (event.hostBanned === true) return "refund_due";
  // Sales were paused after the guest started paying: owe it back rather than sell into a reported event.
  if (event.salesPausedAt) return "refund_due";
  // The event went to review (say its date moved) after the guest started paying: owe it back.
  if (event.reviewHeldAt) return "refund_due";
  if (alreadyPaid || booking.spots !== chargedSpots) return "refund_due";
  // The host changed the price after this checkout started: it no longer pays for the booking.
  if (chargedSantim < booking.spots * event.priceSantim) return "refund_due";
  if (takenByOthers + booking.spots > event.capacity) return "refund_due";
  if (!isLiveBooking(booking, now) && event.startsAt.getTime() <= now.getTime()) return "refund_due";
  return "confirm";
}
