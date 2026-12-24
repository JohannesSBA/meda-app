"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { blockedWhileViewingAs } from "@/lib/admin/viewing-as";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { parseNewRental, parseRental, rentalValues, type RentalErrors, type RentalValues } from "@/lib/bookings/rental-form";
import { bookPitch, cancelPitchBooking, changePitchBooking } from "@/lib/bookings/service";
import { withErrorReporting } from "@/lib/errors";
import { formatEtb } from "@/lib/format";
import { getLocale } from "@/lib/i18n/server";
import { refusedByLimit } from "@/lib/limits/service";
import { PITCH_BOOKING_COPY } from "@/lib/pitch-booking-copy";
import { partnerEventPath } from "@/lib/routes";

/** What a refused form shows: what was typed stays. */
export type RentalFormState = { notice: string } | { error: string; errors: RentalErrors; values: RentalValues } | null;
export type CancelRentalState = { error: string } | null;

/** The signed-in person's id. Whether the pitch is theirs to book is checked where the change is made. */
async function requireUserId(): Promise<string> {
  const user = await getSignedInUser();
  if (!user) redirect(SIGN_IN_PATH);
  return user.id;
}

/** Books a whole pitch for a guest (MED-61), then opens the booking. */
export const bookPitchAction = withErrorReporting(
  { operation: "bookings.book_pitch_action" },
  async (_previous: RentalFormState, formData: FormData): Promise<RentalFormState> => {
    const actorId = await requireUserId();
    const values = rentalValues(formData);
    const refuse = (error: string, errors: RentalErrors = {}) => ({ error, errors, values });
    const blocked = await blockedWhileViewingAs();
    if (blocked) return refuse(blocked);
    const locale = await getLocale();
    const copy = PITCH_BOOKING_COPY[locale];
    const now = new Date();
    const parsed = parseNewRental(formData, now);
    if (!parsed.ok) return refuse(copy.checkFields, parsed.errors);
    const limited = await refusedByLimit("bookByHand", { account: actorId });
    if (limited) return refuse(limited);
    const result = await bookPitch({ actorId, rental: parsed.rental, contact: parsed.contact, payment: parsed.payment, now, locale });
    if (result.ok) redirect(partnerEventPath(result.eventId));
    return refuse(result.reason === "space-taken" ? result.message : copy.refusals[result.reason]);
  },
);

/** Moves a booking or changes its price. `startsAt` is when it was when the form opened: a date long past may stay. */
export const changePitchBookingAction = withErrorReporting(
  (...[eventId]: [string, string, RentalFormState, FormData]) => ({ operation: "bookings.change_pitch_booking_action", details: { eventId } }),
  async (eventId: string, startsAt: string, _previous: RentalFormState, formData: FormData): Promise<RentalFormState> => {
    const actorId = await requireUserId();
    const values = rentalValues(formData);
    const refuse = (error: string, errors: RentalErrors = {}) => ({ error, errors, values });
    const blocked = await blockedWhileViewingAs();
    if (blocked) return refuse(blocked);
    const locale = await getLocale();
    const copy = PITCH_BOOKING_COPY[locale];
    const now = new Date();
    const parsed = parseRental(formData, now, { startsAt: new Date(startsAt) });
    if (!parsed.ok) return refuse(copy.checkFields, parsed.errors);
    const result = await changePitchBooking({ eventId, actorId, rental: parsed.rental, now, locale });
    if (!result.ok) {
      if (result.reason === "space-taken") return refuse(result.message);
      return refuse(result.reason === "below-paid" ? copy.belowPaid(formatEtb(result.paidSantim, locale)) : copy.refusals[result.reason]);
    }
    refresh();
    return { notice: copy.screen.saved };
  },
);

export const cancelPitchBookingAction = withErrorReporting(
  (...[eventId]: [string, CancelRentalState, FormData]) => ({ operation: "bookings.cancel_pitch_booking_action", details: { eventId } }),
  async (eventId: string, _previous: CancelRentalState, formData: FormData): Promise<CancelRentalState> => {
    const actorId = await requireUserId();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    const copy = PITCH_BOOKING_COPY[await getLocale()];
    if (formData.get("confirm") !== "yes") return { error: copy.screen.confirmFirst };
    const result = await cancelPitchBooking({ eventId, actorId, now: new Date() });
    if (!result.ok) return { error: copy.refusals[result.reason] };
    // The page now says it's cancelled.
    refresh();
    return null;
  },
);
