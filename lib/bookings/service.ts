import "server-only";
import { bookRental, cancelRental, changeRental } from "@/lib/bookings/rentals";
import { cache } from "react";
import { appUrl } from "@/lib/app-url";
import { addHandBooking, cancelHandBooking, changeHandBooking } from "@/lib/bookings/by-hand";
import { bookingConfirmedEmail } from "@/lib/bookings/emails";
import { findBooking } from "@/lib/bookings/queries";
import { cancelSpots, reserveSpots, type ReserveResult } from "@/lib/bookings/reserve";
import { getDb } from "@/lib/db/client";
import { appEmailSender } from "@/lib/email/app-sender";
import { reportError, withErrorReporting } from "@/lib/errors";
import { countHold } from "@/lib/limits/service";
import { markPaidDirectly, undoPaidDirectly } from "@/lib/payments/direct";
import { ticketPath } from "@/lib/routes";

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
    const result = await reserveSpots(getDb(), { eventId, user: guest, spots, now, countHold });
    if (result.ok && result.status === "confirmed") await emailConfirmation(guest, result, spots);
    return result;
  },
);

/** Cancels the guest's booking before the event starts. A paid one is flagged for a refund. */
export const cancelMyBooking = withErrorReporting(
  ({ userId, eventId }: { userId: string; eventId: string; now: Date }) => ({
    operation: "bookings.cancel",
    userId,
    details: { eventId },
  }),
  async ({ userId, eventId, now }: { userId: string; eventId: string; now: Date }) => {
    const result = await cancelSpots(getDb(), { eventId, userId, now });
    if (result.ok && result.refundDue.length > 0) {
      // Refunds aren't automated yet: tell the owner so they can refund from Chapa's dashboard.
      await reportError(new Error("A paid booking was cancelled; refund it in Chapa"), {
        operation: "payments.refund_due",
        userId,
        details: { eventId, txRefs: result.refundDue },
      });
    }
    return result;
  },
);

type TeamRequest<Change extends (...args: never[]) => unknown> = Parameters<Change>[1];

/** Adds, changes and cancels bookings a partner's team makes by hand (MED-34). Nobody is emailed: these guests may have no account. */
export const bookByHand = withErrorReporting(
  ({ actorId, eventId }: TeamRequest<typeof addHandBooking>) => ({ operation: "bookings.add_by_hand", userId: actorId, details: { eventId } }),
  (request: TeamRequest<typeof addHandBooking>) => addHandBooking(getDb(), request),
);

export const changeByHand = withErrorReporting(
  ({ actorId, eventId, bookingId }: TeamRequest<typeof changeHandBooking>) => ({ operation: "bookings.change_by_hand", userId: actorId, details: { eventId, bookingId } }),
  (request: TeamRequest<typeof changeHandBooking>) => changeHandBooking(getDb(), request),
);

export const cancelByHand = withErrorReporting(
  ({ actorId, eventId, bookingId }: TeamRequest<typeof cancelHandBooking>) => ({ operation: "bookings.cancel_by_hand", userId: actorId, details: { eventId, bookingId } }),
  (request: TeamRequest<typeof cancelHandBooking>) => cancelHandBooking(getDb(), request),
);

/** Books a whole pitch for one guest, changes that and cancels it (MED-61). */
export const bookPitch = withErrorReporting(
  ({ actorId, rental }: TeamRequest<typeof bookRental>) => ({ operation: "bookings.book_pitch", userId: actorId, details: { spaceId: rental.spaceId } }),
  (request: TeamRequest<typeof bookRental>) => bookRental(getDb(), request),
);

export const changePitchBooking = withErrorReporting(
  ({ actorId, eventId }: TeamRequest<typeof changeRental>) => ({ operation: "bookings.change_pitch_booking", userId: actorId, details: { eventId } }),
  (request: TeamRequest<typeof changeRental>) => changeRental(getDb(), request),
);

export const cancelPitchBooking = withErrorReporting(
  ({ actorId, eventId }: TeamRequest<typeof cancelRental>) => ({ operation: "bookings.cancel_pitch_booking", userId: actorId, details: { eventId } }),
  (request: TeamRequest<typeof cancelRental>) => cancelRental(getDb(), request),
);

/** Records what a guest paid a partner directly, and takes it back (MED-35). Meda moves no money here. */
export const markPaid = withErrorReporting(
  ({ actorId, eventId, bookingId }: TeamRequest<typeof markPaidDirectly>) => ({ operation: "payments.mark_paid_directly", userId: actorId, details: { eventId, bookingId } }),
  (request: TeamRequest<typeof markPaidDirectly>) => markPaidDirectly(getDb(), request),
);

export const undoPaid = withErrorReporting(
  ({ actorId, eventId, paymentId }: TeamRequest<typeof undoPaidDirectly>) => ({ operation: "payments.undo_paid_directly", userId: actorId, details: { eventId, paymentId } }),
  (request: TeamRequest<typeof undoPaidDirectly>) => undoPaidDirectly(getDb(), request),
);

async function emailConfirmation(guest: Guest, result: Extract<ReserveResult, { ok: true }>, spots: number): Promise<void> {
  try {
    const send = appEmailSender();
    if (!send || !guest.email) return;
    await send(
      bookingConfirmedEmail({
        to: guest.email,
        name: guest.name,
        event: result.event,
        spots,
        totalSantim: result.totalSantim,
        payment: result.event.payment,
        link: appUrl(ticketPath(result.bookingId)),
      }),
    );
  } catch (error) {
    await reportError(error, { operation: "bookings.confirmation_email", userId: guest.id, details: { bookingId: result.bookingId } });
  }
}
