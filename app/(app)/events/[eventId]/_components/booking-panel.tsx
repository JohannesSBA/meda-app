import Link from "next/link";
import { actionClassName } from "@/components/ui/action-styles";
import { ticketPath } from "@/lib/routes";
import { TICKET_COPY } from "@/lib/ticket-copy";
import { BookForm } from "@/app/(app)/events/[eventId]/_components/book-form";
import { PayForm } from "@/app/(app)/events/[eventId]/_components/pay-form";
import { CancelBookingForm } from "@/app/(app)/events/[eventId]/_components/cancel-booking-form";
import { BOOKING_COPY as copy } from "@/lib/booking-copy";
import type { MyBooking } from "@/lib/bookings/queries";
import { formatTime } from "@/lib/format";

/**
 * A guest's booking on the event page: their live booking with a way to cancel it, or the form
 * to book. `booking` must already be live (lib/bookings/rules.ts, isLiveBooking) or null.
 * `locked` once the event has started: the booking is shown, without ways to change it.
 */
export function BookingPanel({
  eventId,
  priceSantim,
  spotsLeft,
  booking,
  locked,
}: {
  eventId: string;
  priceSantim: number;
  spotsLeft: number;
  booking: MyBooking | null;
  locked: boolean;
}) {
  if (!booking) return <BookForm eventId={eventId} priceSantim={priceSantim} spotsLeft={spotsLeft} />;
  const confirmed = booking.status === "confirmed";
  return (
    <div className="grid gap-4">
      <div className="grid gap-1">
        <p className="text-lg font-medium">{confirmed ? copy.booked(booking.spots) : copy.pending(booking.spots)}</p>
        <p className="text-base text-muted">
          {confirmed
            ? copy.bookedNote
            : copy.pendingNote(booking.holdExpiresAt ? formatTime(booking.holdExpiresAt.toISOString()) : null)}
        </p>
      </div>
      {confirmed ? (
        <Link href={ticketPath(booking.id)} className={actionClassName("primary", "justify-self-start")}>
          {TICKET_COPY.showTicket}
        </Link>
      ) : locked ? null : (
        <PayForm eventId={eventId} totalSantim={priceSantim * booking.spots} />
      )}
      {locked ? null : <CancelBookingForm eventId={eventId} />}
    </div>
  );
}
