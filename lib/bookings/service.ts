import "server-only";
import { cache } from "react";
import { appUrl } from "@/lib/app-url";
import { DEFAULT_AUTH_EMAIL_FROM } from "@/lib/auth/auth-emails";
import { bookingConfirmedEmail } from "@/lib/bookings/emails";
import { findBooking } from "@/lib/bookings/queries";
import { cancelSpots, reserveSpots, type ReserveResult } from "@/lib/bookings/reserve";
import { getDb } from "@/lib/db/client";
import { createEmailSender, readEmailProvider } from "@/lib/email/email-provider";
import { reportError, withErrorReporting } from "@/lib/errors";
import { eventPath } from "@/lib/routes";

type Guest = { id: string; name: string; email: string };

/** The signed-in person's booking for the event page, or null. Shared per request. */
export const loadMyBooking = cache(
  withErrorReporting(
    (eventId: string, userId: string) => ({ operation: "bookings.mine", userId, details: { eventId } }),
    (eventId: string, userId: string) => findBooking(getDb(), { eventId, userId }),
  ),
);

/**
 * Books spots for the guest (issue #29). A confirmed booking also gets an email; a failed email
 * is reported but never undoes the booking, which is already stored.
 */
export const bookSpots = withErrorReporting(
  ({ guest, eventId }: { guest: Guest; eventId: string; spots: number; now: Date }) => ({
    operation: "bookings.book",
    userId: guest.id,
    details: { eventId },
  }),
  async ({ guest, eventId, spots, now }: { guest: Guest; eventId: string; spots: number; now: Date }): Promise<ReserveResult> => {
    const result = await reserveSpots(getDb(), { eventId, user: guest, spots, now });
    if (result.ok && result.status === "confirmed") await emailConfirmation(guest, result, spots);
    return result;
  },
);

/** Cancels the guest's booking before the event starts. */
export const cancelMyBooking = withErrorReporting(
  ({ userId, eventId }: { userId: string; eventId: string; now: Date }) => ({
    operation: "bookings.cancel",
    userId,
    details: { eventId },
  }),
  ({ userId, eventId, now }: { userId: string; eventId: string; now: Date }) => cancelSpots(getDb(), { eventId, userId, now }),
);

async function emailConfirmation(guest: Guest, result: Extract<ReserveResult, { ok: true }>, spots: number): Promise<void> {
  try {
    const send = createEmailSender(readEmailProvider(), {
      from: process.env.APP_EMAIL_FROM?.trim() || process.env.AUTH_EMAIL_FROM?.trim() || DEFAULT_AUTH_EMAIL_FROM,
    });
    if (!send || !guest.email) return;
    await send(
      bookingConfirmedEmail({
        to: guest.email,
        name: guest.name,
        event: result.event,
        spots,
        totalSantim: result.totalSantim,
        link: appUrl(eventPath(result.event.id)),
      }),
    );
  } catch (error) {
    await reportError(error, { operation: "bookings.confirmation_email", userId: guest.id, details: { bookingId: result.bookingId } });
  }
}
