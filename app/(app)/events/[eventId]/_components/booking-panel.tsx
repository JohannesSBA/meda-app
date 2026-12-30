import { FeatureGate } from "@/components/feature-flags/provider";
import Link from "next/link";
import { ActionDock } from "@/components/ui/action-dock";
import { actionClassName } from "@/components/ui/action-styles";
import { legalPath, ticketPath } from "@/lib/routes";
import { TICKET_COPY } from "@/lib/ticket-copy";
import { BookForm } from "@/app/(app)/events/[eventId]/_components/book-form";
import { PayForm } from "@/app/(app)/events/[eventId]/_components/pay-form";
import { CancelBookingForm } from "@/app/(app)/events/[eventId]/_components/cancel-booking-form";
import { HoldCountdown } from "@/app/(app)/events/[eventId]/_components/hold-countdown";
import { BOOKING_COPY } from "@/lib/booking-copy";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/locales";
import type { MyBooking } from "@/lib/bookings/queries";
import { onlinePriceSantim, type EventPayment } from "@/lib/events/payment";
import { formatEtb, formatTime } from "@/lib/format";

/**
 * A guest's booking on the event page: their live booking with a way to cancel it, or the form
 * to book. A guest who has been checked in sees when instead of Cancel: the server refuses to
 * cancel a used ticket (lib/bookings/queries.ts, markBookingCancelled). `booking` must already be live (lib/bookings/rules.ts, isLiveBooking) or null.
 * `locked` once the event has started: the booking is shown, without ways to change it.
 * `hostBanned` when an admin banned the host (issue #80): a held booking can be cancelled, not paid.
 * `salesPaused` when guests reported the event (issue #85): no new bookings, and a hold can't be paid.
 * `inReview` when a red flag sent the event to Meda (issue #86): the same, with its own note.
 * `payment` is `direct` when guests pay the partner (MED-35): booking confirms at once and the panel says what to pay.
 * `partnerPaused` when an admin paused the partner running it (MED-18): no new bookings, but a hold can still be paid.
 */
const GUARANTEE_LINK =
  "rounded-sm font-semibold text-ink underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

export function BookingPanel({
  eventId,
  priceSantim,
  payment = "online",
  spotsLeft,
  booking,
  locked,
  hostBanned = false,
  salesPaused = false,
  inReview = false,
  partnerPaused = false,
  locale = DEFAULT_LOCALE,
}: {
  eventId: string;
  priceSantim: number;
  payment?: EventPayment;
  spotsLeft: number;
  booking: MyBooking | null;
  locked: boolean;
  hostBanned?: boolean;
  salesPaused?: boolean;
  inReview?: boolean;
  partnerPaused?: boolean;
  locale?: Locale;
}) {
  const copy = BOOKING_COPY[locale];
  const pausedNote = salesPaused ? copy.salesPausedNote : inReview ? copy.inReviewNote : null;
  // Next to every way to pay (issue #87): what Meda promises if the event doesn't happen, or that it can't (MED-35).
  const isDirect = payment === "direct";
  const guarantee =
    priceSantim > 0 ? (
      <p className="text-sm text-muted">
        {isDirect ? copy.direct.notCovered : copy.guarantee}{" "}
        <Link href={legalPath("buyer-guarantee")} className={GUARANTEE_LINK}>
          {copy.guaranteeLink}
        </Link>
      </p>
    ) : null;
  if (!booking) {
    if (pausedNote) return <p className="text-base text-muted">{pausedNote}</p>;
    if (partnerPaused) return <p className="text-base text-muted">{copy.refusals["partner-paused"]}</p>;
    const content = (
      <div className="grid gap-3">
        <BookForm eventId={eventId} priceSantim={priceSantim} payment={payment} spotsLeft={spotsLeft} />
        {guarantee}
      </div>
    );
    return onlinePriceSantim({ priceSantim, payment }) > 0 ? <FeatureGate feature="chapa_payments" fallback={<p className="text-base text-muted">{copy.paymentsUnavailable}</p>}>{content}</FeatureGate> : content;
  }
  const confirmed = booking.status === "confirmed";
  const checkedInAt = booking.checkedInAt;
  const paidSantim = booking.paidToPartnerSantim;
  const leftToPay = isDirect ? priceSantim * booking.spots - paidSantim : 0;
  return (
    <div className="grid gap-4">
      {checkedInAt ? (
        <div className="grid gap-1">
          <p className="text-lg font-medium">{copy.checkedIn}</p>
          <p className="text-base text-muted">{copy.checkedInAt(formatTime(checkedInAt.toISOString(), locale))}</p>
        </div>
      ) : (
        <div className="grid gap-1">
          <p className="text-lg font-medium">{confirmed ? copy.booked(booking.spots) : copy.pending(booking.spots)}</p>
          <p className="text-base text-muted">
            {confirmed
              ? copy.bookedNote
              : copy.pendingNote(booking.holdExpiresAt ? formatTime(booking.holdExpiresAt.toISOString(), locale) : null)}
          </p>
          {!confirmed && !locked && booking.holdExpiresAt ? <HoldCountdown until={booking.holdExpiresAt.toISOString()} /> : null}
        </div>
      )}
      {confirmed && isDirect ? (
        <div className="grid gap-1">
          {paidSantim > 0 ? <p className="text-lg font-medium tabular-nums">{copy.direct.paid(formatEtb(paidSantim, locale))}</p> : null}
          {leftToPay > 0 ? <p className="text-lg font-medium tabular-nums">{copy.direct.due(formatEtb(leftToPay, locale))}</p> : null}
          {guarantee}
        </div>
      ) : null}
      {confirmed ? (
        <ActionDock>
          <Link href={ticketPath(booking.id)} className={actionClassName("primary", "md:flex-1")}>
            {TICKET_COPY[locale].showTicket}
          </Link>
        </ActionDock>
      ) : locked ? null : hostBanned ? (
        <p className="text-base text-muted">{copy.hostBannedNote}</p>
      ) : pausedNote ? (
        <p className="text-base text-muted">{pausedNote}</p>
      ) : (
        <>
          <FeatureGate feature="chapa_payments" fallback={<p className="text-base text-muted">{copy.paymentsOff}</p>}><PayForm eventId={eventId} totalSantim={priceSantim * booking.spots} /></FeatureGate>
          {guarantee}
        </>
      )}
      {locked || checkedInAt ? null : <CancelBookingForm eventId={eventId} />}
    </div>
  );
}
