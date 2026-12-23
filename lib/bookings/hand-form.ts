import type { ContactInput } from "@/lib/organizations/contacts";
import { PARTNER_LIMITS, parseEmailField } from "@/lib/organizations/partner-form";
import { parsePhone } from "@/lib/people/phone";

/** The form a partner's team adds a booking with (MED-34). Pure. */

export const HAND_BOOKING_LIMITS = { nameMax: 80, phoneMax: 30, emailMax: PARTNER_LIMITS.emailMax, notesMax: 500 } as const;

export const HAND_BOOKING_FIELDS = ["name", "phone", "spots", "email", "notes"] as const;
export type HandBookingField = (typeof HAND_BOOKING_FIELDS)[number];
export type HandBookingErrors = Partial<Record<HandBookingField, true>>;
export type HandBookingValues = Record<HandBookingField, string>;

export function handBookingValues(formData: FormData): HandBookingValues {
  return Object.fromEntries(HAND_BOOKING_FIELDS.map((field) => [field, String(formData.get(field) ?? "")])) as HandBookingValues;
}

/** A whole number of spots, at least 1, or null. */
export function parseSpots(typed: FormDataEntryValue | null): number | null {
  const text = String(typed ?? "").trim();
  return /^[1-9]\d{0,5}$/.test(text) ? Number(text) : null;
}

export function parseHandBooking(formData: FormData): { ok: true; contact: ContactInput; spots: number } | { ok: false; errors: HandBookingErrors } {
  const values = handBookingValues(formData);
  const name = values.name.trim();
  const notes = values.notes.trim();
  const phone = values.phone.trim() ? parsePhone(values.phone) : null;
  const spots = parseSpots(values.spots);
  const email = values.email.trim() ? parseEmailField(formData) : null;

  const errors: HandBookingErrors = {};
  if (!name || name.length > HAND_BOOKING_LIMITS.nameMax) errors.name = true;
  if (values.phone.trim() && !phone) errors.phone = true;
  if (email && !email.ok) errors.email = true;
  if (notes.length > HAND_BOOKING_LIMITS.notesMax) errors.notes = true;
  if (spots === null) errors.spots = true;
  if (spots === null || Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, spots, contact: { name, phone, email: email?.ok ? email.input : null, notes: notes || null } };
}
