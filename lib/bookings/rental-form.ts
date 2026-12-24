import { parseContact, type HandBookingErrors } from "@/lib/bookings/hand-form";
import { etbToSantim, NEW_EVENT_LIMITS } from "@/lib/events/new-event";
import type { ContactInput } from "@/lib/organizations/contacts";
import { DIRECT_PAYMENT_METHODS, type DirectPaymentInput } from "@/lib/payments/direct-rules";
import { addisAbabaToUtc } from "@/lib/time";
import { isUuid } from "@/lib/uuid";

/** The forms that book a whole pitch for one guest, and change that booking (MED-61). Pure. */

const DAY_MS = 24 * 3_600_000;

export const RENTAL_LIMITS = {
  /** The lengths offered, in minutes: every half hour up to eight hours. */
  minutes: Array.from({ length: 16 }, (_, index) => (index + 1) * 30) as readonly number[],
  /** Past ones can be written down too, so the records are whole. */
  daysBack: 90,
  daysAhead: 366,
} as const;

export const RENTAL_FIELDS = ["spaceId", "date", "time", "minutes", "price", "name", "phone", "method", "paid"] as const;
export type RentalField = (typeof RENTAL_FIELDS)[number];
export type RentalValues = Record<RentalField, string>;

type RentalProblem = "required" | "too-far-back" | "too-far-ahead" | "invalid" | "too-much" | "nothing-to-pay";
export type RentalErrors = Partial<Record<Exclude<RentalField, "name" | "phone" | "method">, RentalProblem>> & Pick<HandBookingErrors, "name" | "phone">;

/** Which pitch, when, for how long, and what the whole of it costs. */
export type RentalInput = { spaceId: string; startsAt: Date; durationMinutes: number; priceSantim: number };

export function rentalValues(formData: FormData): RentalValues {
  return Object.fromEntries(RENTAL_FIELDS.map((field) => [field, String(formData.get(field) ?? "").trim()])) as RentalValues;
}

/** What `minutes` on a pitch cost at its hourly rate, to the nearest birr. Null without a rate. */
export function rentalPrice(hourlyRateSantim: number | null, minutes: number): number | null {
  return hourlyRateSantim === null ? null : Math.round((hourlyRateSantim * minutes) / 6000) * 100;
}

type Parsed<Result> = ({ ok: true } & Result) | { ok: false; errors: RentalErrors };

/** The pitch, time and price. `current` is the booking being changed: it may keep a time that is long past. */
export function parseRental(formData: FormData, now: Date, current?: Pick<RentalInput, "startsAt">): Parsed<{ rental: RentalInput }> {
  const values = rentalValues(formData);
  const errors: RentalErrors = {};
  if (!isUuid(values.spaceId)) errors.spaceId = "required";

  const startsAt = addisAbabaToUtc(values.date, values.time);
  if (!startsAt) {
    if (addisAbabaToUtc(values.date, "00:00")) errors.time = "required";
    else errors.date = "required";
  } else if (startsAt.getTime() !== current?.startsAt.getTime()) {
    if (startsAt.getTime() < now.getTime() - RENTAL_LIMITS.daysBack * DAY_MS) errors.date = "too-far-back";
    if (startsAt.getTime() > now.getTime() + RENTAL_LIMITS.daysAhead * DAY_MS) errors.date = "too-far-ahead";
  }

  const durationMinutes = Number(values.minutes);
  if (!RENTAL_LIMITS.minutes.includes(durationMinutes)) errors.minutes = "required";

  const priceSantim = values.price === "" ? null : etbToSantim(values.price);
  if (values.price === "") errors.price = "required";
  else if (priceSantim === null || priceSantim > NEW_EVENT_LIMITS.priceMaxEtb * 100) errors.price = "invalid";

  if (!startsAt || priceSantim === null || Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, rental: { spaceId: values.spaceId, startsAt, durationMinutes, priceSantim } };
}

/** What the guest paid on the spot: null when no method is picked. An empty amount is the whole price. */
function parsePaid({ method: typed, paid }: RentalValues, priceSantim: number | null): { payment: DirectPaymentInput | null } | { problem: RentalProblem } {
  const method = DIRECT_PAYMENT_METHODS.find((known) => known === typed);
  if (!method) return { payment: null };
  if (priceSantim === 0) return { problem: "nothing-to-pay" };
  const amountSantim = paid === "" ? priceSantim : etbToSantim(paid);
  // Without a valid price, that is the error to fix first.
  if (priceSantim === null) return { payment: null };
  if (!amountSantim) return { problem: "invalid" };
  return amountSantim > priceSantim ? { problem: "too-much" } : { payment: { method, amountSantim } };
}

/** A new booking: the pitch and time, who it's for, and what they paid already. */
export function parseNewRental(formData: FormData, now: Date): Parsed<{ rental: RentalInput; contact: ContactInput; payment: DirectPaymentInput | null }> {
  const rental = parseRental(formData, now);
  const contact = parseContact(formData);
  const values = rentalValues(formData);
  const paid = parsePaid(values, etbToSantim(values.price));
  if (rental.ok && contact.ok && "payment" in paid) return { ok: true, rental: rental.rental, contact: contact.contact, payment: paid.payment };
  return {
    ok: false,
    errors: { ...(rental.ok ? {} : rental.errors), ...(contact.ok ? {} : contact.errors), ...("problem" in paid ? { paid: paid.problem } : {}) },
  };
}
