"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { blockedWhileViewingAs } from "@/lib/admin/viewing-as";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { BOOKING_COPY } from "@/lib/booking-copy";
import { getLocale } from "@/lib/i18n/server";
import { bookSpots, cancelMyBooking } from "@/lib/bookings/service";
import { withErrorReporting } from "@/lib/errors";
import { tooManyTriesMessage } from "@/lib/limits/answer";
import { refusedByLimit } from "@/lib/limits/service";
import { payForBooking } from "@/lib/payments/service";
import { REPORT_COPY } from "@/lib/report-copy";
import { reportEvent } from "@/lib/reports/service";

/** What the booking form shows after a try: nothing, or why it didn't work. */
export type BookingFormState = { error: string | null };

function readEventId(formData: FormData): string {
  const value = formData.get("eventId");
  return typeof value === "string" ? value : "";
}

/** Books the chosen spots for the signed-in person, then re-renders the event page. */
export const bookSpotsAction = withErrorReporting(
  { operation: "bookings.book_action" },
  async (_previous: BookingFormState, formData: FormData): Promise<BookingFormState> => {
    const user = await getSignedInUser();
    if (!user) redirect(SIGN_IN_PATH);
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };

    const limited = await refusedByLimit("book", { account: user.id });
    if (limited) return { error: limited };
    const spots = Number(formData.get("spots"));
    const result = await bookSpots({
      guest: { id: user.id, name: user.name, email: user.email },
      eventId: readEventId(formData),
      spots,
      now: new Date(),
    });
    if (!result.ok) {
      const locale = await getLocale();
      if (result.reason === "too-many-tries") return { error: tooManyTriesMessage(result.waitMinutes, locale) };
      const copy = BOOKING_COPY[locale];
      const reason = copy.refusals[result.reason];
      return { error: result.spotsLeft === undefined ? reason : `${reason} ${copy.spotsLeftNow(result.spotsLeft)}` };
    }
    // A paid booking is held; go straight on to pay for it.
    if (result.status === "pending") return goToCheckout(user, readEventId(formData));
    refresh();
    return { error: null };
  },
);

/** Sends the person to Chapa to pay for their held spots. */
export const payBookingAction = withErrorReporting(
  { operation: "payments.pay_action" },
  async (_previous: BookingFormState, formData: FormData): Promise<BookingFormState> => {
    const user = await getSignedInUser();
    if (!user) redirect(SIGN_IN_PATH);
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    return goToCheckout(user, readEventId(formData));
  },
);

async function goToCheckout(user: { id: string; name: string; email: string }, eventId: string): Promise<BookingFormState> {
  const limited = await refusedByLimit("startPayment", { account: user.id });
  if (limited) {
    refresh();
    return { error: limited };
  }
  const result = await payForBooking({ payer: { id: user.id, name: user.name, email: user.email }, eventId, now: new Date() });
  if (!result.ok) {
    refresh();
    const copy = BOOKING_COPY[await getLocale()];
    return { error: result.reason === "payments-off" ? copy.paymentsOff : copy.refusals[result.reason] };
  }
  redirect(result.checkoutUrl);
}

/** Cancels the signed-in person's booking, then re-renders the event page. */
export const cancelBookingAction = withErrorReporting(
  { operation: "bookings.cancel_action" },
  async (_previous: BookingFormState, formData: FormData): Promise<BookingFormState> => {
    const user = await getSignedInUser();
    if (!user) redirect(SIGN_IN_PATH);
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };

    const result = await cancelMyBooking({ userId: user.id, eventId: readEventId(formData), now: new Date() });
    if (!result.ok) return { error: BOOKING_COPY[await getLocale()].refusals[result.reason] };
    refresh();
    return { error: null };
  },
);

/** What the report form shows after a try: nothing yet, sent, or why it didn't work. */
export type ReportFormState = { sent: boolean; error: string | null; field?: "reason" };

/** Sends the signed-in person's report on the event (issue #85). */
export const reportEventAction = withErrorReporting(
  { operation: "reports.report_action" },
  async (_previous: ReportFormState, formData: FormData): Promise<ReportFormState> => {
    const user = await getSignedInUser();
    if (!user) redirect(SIGN_IN_PATH);
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { sent: false, error: blocked };
    const result = await reportEvent({
      userId: user.id,
      eventId: readEventId(formData),
      reason: formData.get("reason"),
      note: formData.get("note"),
      now: new Date(),
    });
    if (!result.ok) {
      const error = REPORT_COPY[await getLocale()].refusals[result.reason];
      // No reason chosen is about the choice itself, so it shows beside it.
      return result.reason === "invalid" ? { sent: false, error, field: "reason" } : { sent: false, error };
    }
    // A report that paused sales changes what the page offers everyone.
    if (result.paused) refresh();
    return { sent: true, error: null };
  },
);
