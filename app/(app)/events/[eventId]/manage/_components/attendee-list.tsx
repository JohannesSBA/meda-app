import type { ReactNode } from "react";
import { ListRow } from "@/components/ui/list-row";
import { TEXT_LINK } from "@/components/ui/link-styles";
import { isLiveBooking } from "@/lib/bookings/rules";
import { DIRECT_PAYMENT_COPY } from "@/lib/direct-payment-copy";
import type { Attendee } from "@/lib/events/manage";
import { formatEtb } from "@/lib/format";
import { HAND_BOOKING_COPY } from "@/lib/hand-booking-copy";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/locales";
import { MANAGE_COPY } from "@/lib/manage-copy";
import { formatPhone } from "@/lib/people/phone";
import { TICKET_COPY } from "@/lib/ticket-copy";

type AttendeeListProps = {
  attendees: Attendee[];
  now: Date;
  locale?: Locale;
  /** What a guest still has to pay the partner. */
  leftSantim?: (row: Attendee) => number;
  /** What a partner's team can do with a booking: change one made by hand (MED-34), record a payment (MED-35). Null when there is nothing. */
  renderControls?: (row: Attendee) => ReactNode;
};

/** Everyone who booked: a name, their spots and how their booking stands. A row a partner's team can act on opens. */
export function AttendeeList({ attendees, now, locale = DEFAULT_LOCALE, leftSantim = () => 0, renderControls }: AttendeeListProps) {
  const copy = MANAGE_COPY[locale];
  return (
    <ul className="grid border-t border-rule">
      {attendees.map((row) => {
        // A lapsed hold no longer holds spots: it reads as cancelled.
        const status = row.status === "pending" && !isLiveBooking(row, now) ? "cancelled" : row.status;
        const name = row.name ?? copy.unknownName;
        const left = leftSantim(row);
        const isDone = status === "confirmed" && left === 0;
        const value = isDone ? (row.checkedInAt ? copy.checkedIn : row.paid || row.direct.length > 0 ? <span className="text-good">{copy.paid}</span> : copy.status.confirmed) : status === "confirmed" ? DIRECT_PAYMENT_COPY[locale].toPay(formatEtb(left, locale)) : copy.status[status];
        const detail = [TICKET_COPY[locale].spots(row.spots), row.contact ? HAND_BOOKING_COPY[locale].byHand : null, row.checkedInAt && !isDone ? copy.checkedIn : null].filter(Boolean).join(" · ");
        const controls = renderControls?.(row);
        const isMuted = status === "cancelled";
        return (
          <ListRow
            key={row.bookingId}
            title={isMuted ? <span className="text-muted">{name}</span> : name}
            detail={detail}
            value={isMuted ? <span className="text-muted">{value}</span> : value}
            opens={
              row.contact || controls ? (
                <>
                  {row.contact?.phone || row.contact?.email ? (
                    <p className="flex flex-wrap gap-x-6">
                      {row.contact.phone ? (
                        <a href={`tel:${row.contact.phone}`} className={`${TEXT_LINK} inline-flex min-h-11 items-center tabular-nums`}>
                          {formatPhone(row.contact.phone)}
                        </a>
                      ) : null}
                      {row.contact.email ? (
                        <a href={`mailto:${row.contact.email}`} className={`${TEXT_LINK} inline-flex min-h-11 items-center break-all`}>
                          {row.contact.email}
                        </a>
                      ) : null}
                    </p>
                  ) : null}
                  {row.contact?.notes ? <p className="max-w-prose text-base break-words whitespace-pre-line text-muted">{row.contact.notes}</p> : null}
                  {controls}
                </>
              ) : undefined
            }
          />
        );
      })}
    </ul>
  );
}
