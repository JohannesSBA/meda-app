import "server-only";
import type { RentalFormState } from "@/app/(partner)/partner/bookings/pitch-actions";
import { parseNewRental, rentalValues, type RentalErrors } from "@/lib/bookings/rental-form";
import { bookPitch } from "@/lib/bookings/service";
import { getLocale } from "@/lib/i18n/server";
import { refusedByLimit } from "@/lib/limits/service";
import { PITCH_BOOKING_COPY } from "@/lib/pitch-booking-copy";

/** Books a whole pitch from its form (MED-61): the new booking, or what the form shows when it's refused. Whether the pitch is theirs to book is checked where the change is made. */
export async function bookPitchFromForm(actorId: string, formData: FormData): Promise<{ eventId: string; startsAt: Date } | NonNullable<RentalFormState>> {
  const values = rentalValues(formData);
  const refuse = (error: string, errors: RentalErrors = {}) => ({ error, errors, values });
  const locale = await getLocale();
  const copy = PITCH_BOOKING_COPY[locale];
  const now = new Date();
  const parsed = parseNewRental(formData, now);
  if (!parsed.ok) return refuse(copy.checkFields, parsed.errors);
  const limited = await refusedByLimit("bookByHand", { account: actorId });
  if (limited) return refuse(limited);
  const { rental, contact, payment } = parsed;
  const result = await bookPitch({ actorId, rental, contact, payment, now, locale });
  if (result.ok) return { eventId: result.eventId, startsAt: rental.startsAt };
  return refuse(result.reason === "space-taken" ? result.message : copy.refusals[result.reason]);
}
