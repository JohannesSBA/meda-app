import { isLiveBooking, type BookingState } from "@/lib/bookings/rules";

/**
 * Payment rules (issue #30). Pure: no Chapa, no database. A booking counts as paid only after
 * Meda has verified the transaction with Chapa itself (AGENTS.md §10, Payments).
 */

export const PAYMENT_STATUSES = ["initialized", "paid", "failed", "refund_due"] as const;
/**
 * - `initialized`: checkout started, nothing verified yet.
 * - `paid`: Chapa verified it and the booking is confirmed.
 * - `failed`: Chapa says it failed (or its amount didn't match); the person can try again.
 * - `refund_due`: Chapa verified the money, but the hold had run out and the spots were gone, so
 *   the booking couldn't be confirmed. The owner is alerted; refunds are a follow-up.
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
 * started. Otherwise the booking is confirmed.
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
  event: { capacity: number; startsAt: Date; cancelledAt: Date | null; priceSantim: number };
  chargedSpots: number;
  /** What this payment charged, in santim. */
  chargedSantim: number;
  alreadyPaid: boolean;
  takenByOthers: number;
  now: Date;
}): "confirm" | "refund_due" {
  // The host cancelled the event while the guest was paying: there is nothing to confirm.
  if (event.cancelledAt !== null) return "refund_due";
  if (alreadyPaid || booking.spots !== chargedSpots) return "refund_due";
  // The host changed the price after this checkout started: it no longer pays for the booking.
  if (chargedSantim < booking.spots * event.priceSantim) return "refund_due";
  if (takenByOthers + booking.spots > event.capacity) return "refund_due";
  if (!isLiveBooking(booking, now) && event.startsAt.getTime() <= now.getTime()) return "refund_due";
  return "confirm";
}
