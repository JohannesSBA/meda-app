import type { BookingRow, EventRow } from "@/lib/db/schema";
import { etbToSantim } from "@/lib/events/new-event";

/**
 * Money guests pay a partner directly (MED-35). Meda only writes down what the partner's team says
 * it received: it never holds, pays out or refunds this money.
 */
export const DIRECT_PAYMENT_METHODS = ["cash", "bank_transfer", "mobile_money"] as const;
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

export type DirectPaymentRefusal = "no-booking" | "nothing-due" | "already-paid" | "too-much";

/** Whether the team may record `amountSantim` for a booking. Less than the whole price is fine: the rest shows as still to pay. */
export function decideDirectPayment({ isLive, dueSantim, isPaid, amountSantim }: { isLive: boolean; dueSantim: number; isPaid: boolean; amountSantim: number }): { ok: true } | { ok: false; reason: DirectPaymentRefusal } {
  if (!isLive) return { ok: false, reason: "no-booking" };
  if (isPaid) return { ok: false, reason: "already-paid" };
  if (dueSantim <= 0) return { ok: false, reason: "nothing-due" };
  // Most likely a slip, such as a zero too many.
  if (amountSantim > dueSantim) return { ok: false, reason: "too-much" };
  return { ok: true };
}
