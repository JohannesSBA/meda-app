import type { BookingRow, DirectPaymentRow, EventRow } from "@/lib/db/schema";
import { etbToSantim } from "@/lib/events/new-event";

/**
 * Money guests pay a partner directly (MED-35). Meda only writes down what the partner's team says
 * it received: it never holds, pays out or refunds this money.
 */
export const DIRECT_PAYMENT_METHODS = ["cash", "bank_transfer", "mobile_money", "other"] as const;
export type DirectPaymentMethod = (typeof DIRECT_PAYMENT_METHODS)[number];

/**
 * What a booking costs, paid to the partner: any booking on an event paid directly, and one the team
 * made by hand on an event others pay for online, because that guest never went through Chapa.
 */
export function dueToPartnerSantim(event: Pick<EventRow, "organizationId" | "payment" | "priceSantim">, booking: Pick<BookingRow, "contactId" | "spots">): number {
  if (event.organizationId === null) return 0;
  return event.payment === "direct" || booking.contactId !== null ? event.priceSantim * booking.spots : 0;
}

export type DirectPaymentInput = { method: DirectPaymentMethod; amountSantim: number };

/** The "mark paid" form: null when the method is unknown or the amount isn't a price in ETB above 0. */
export function parseDirectPayment(formData: FormData): DirectPaymentInput | null {
  const method = DIRECT_PAYMENT_METHODS.find((known) => known === formData.get("method"));
  const amountSantim = etbToSantim(String(formData.get("amountEtb") ?? "").trim());
  return method && amountSantim ? { method, amountSantim } : null;
}

/** A payment that isn't undone. `paidAt` is when the team recorded it, as an ISO string. */
export type RecordedPayment = Pick<DirectPaymentRow, "id" | "amountSantim" | "method"> & { paidAt: string };

export function sumPayments(recorded: readonly Pick<RecordedPayment, "amountSantim">[]): number {
  return recorded.reduce((sum, { amountSantim }) => sum + amountSantim, 0);
}

export type DirectPaymentRefusal = "no-booking" | "nothing-due" | "already-paid" | "too-much";

type PaymentToDecide = {
  isLive: boolean;
  /** What the whole booking costs, paid to the partner. */
  dueSantim: number;
  /** What the partner recorded so far. */
  paidSantim: number;
  isPaidOnline: boolean;
  amountSantim: number;
};

/** Whether the team may record `amountSantim` for a booking. A guest can pay in parts (MED-62), such as a deposit and later the rest. */
export function decideDirectPayment({ isLive, dueSantim, paidSantim, isPaidOnline, amountSantim }: PaymentToDecide): { ok: true } | { ok: false; reason: DirectPaymentRefusal } {
  if (!isLive) return { ok: false, reason: "no-booking" };
  if (isPaidOnline) return { ok: false, reason: "already-paid" };
  if (dueSantim <= 0) return { ok: false, reason: "nothing-due" };
  if (paidSantim >= dueSantim) return { ok: false, reason: "already-paid" };
  // Most likely a slip, such as a zero too many.
  if (amountSantim > dueSantim - paidSantim) return { ok: false, reason: "too-much" };
  return { ok: true };
}
