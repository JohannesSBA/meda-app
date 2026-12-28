import type { ReactNode } from "react";
import { TEXT_LINK } from "@/components/ui/link-styles";
import { isLiveBooking } from "@/lib/bookings/rules";
import type { Attendee } from "@/lib/events/manage";
import { HAND_BOOKING_COPY } from "@/lib/hand-booking-copy";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/locales";
import { MANAGE_COPY } from "@/lib/manage-copy";
import { formatPhone } from "@/lib/people/phone";
import { TICKET_COPY } from "@/lib/ticket-copy";

type AttendeeListProps = {
  attendees: Attendee[];
  now: Date;
  locale?: Locale;
  /** What a partner's team can do with a booking: change one made by hand (MED-34), record a payment (MED-35). */
  renderControls?: (row: Attendee) => ReactNode;
};

/** Everyone who booked: name, spots, where their booking stands, paid, checked in. */
export function AttendeeList({ attendees, now, locale = DEFAULT_LOCALE, renderControls }: AttendeeListProps) {
  const copy = MANAGE_COPY[locale];
  if (attendees.length === 0) return <p className="text-base text-muted">{copy.attendeesEmpty}</p>;
  return (
    <ul className="grid divide-y divide-rule border-y border-rule">
      {attendees.map((row) => {
        // A lapsed hold no longer holds spots: it reads as cancelled.
        const status = row.status === "pending" && !isLiveBooking(row, now) ? "cancelled" : row.status;
        return (
          <li key={row.bookingId} className={`flex flex-wrap items-center justify-between gap-2 py-3 ${status === "cancelled" ? "text-muted" : ""}`}>
            <span className="grid min-w-0">
              <span className="text-lg font-medium break-words">{row.name ?? copy.unknownName}</span>
              <span className="text-base text-muted tabular-nums">{TICKET_COPY[locale].spots(row.spots)}</span>
              {row.contact?.phone ? (
                <a href={`tel:${row.contact.phone}`} className={`${TEXT_LINK} inline-flex min-h-11 items-center justify-self-start tabular-nums`}>
                  {formatPhone(row.contact.phone)}
                </a>
              ) : null}
              {row.contact?.email ? (
                <a href={`mailto:${row.contact.email}`} className={`${TEXT_LINK} inline-flex min-h-11 items-center justify-self-start break-all`}>
                  {row.contact.email}
                </a>
              ) : null}
              {row.contact?.notes ? <span className="max-w-prose text-base break-words whitespace-pre-line text-muted">{row.contact.notes}</span> : null}
            </span>
            <span className="flex flex-wrap gap-2 text-sm font-medium">
              {row.contact ? <span className="px-1 py-1 text-muted">{HAND_BOOKING_COPY[locale].byHand}</span> : null}
              <span className="rounded-full px-3 py-1 ring-1 ring-rule">{copy.status[status]}</span>
              {row.paid ? <span className="rounded-full bg-good/10 px-3 py-1 text-good">{copy.paid}</span> : null}
              {row.checkedInAt ? <span className="rounded-full bg-pitch px-3 py-1 text-paper">{copy.checkedIn}</span> : null}
            </span>
            {renderControls?.(row)}
          </li>
        );
      })}
    </ul>
  );
}
