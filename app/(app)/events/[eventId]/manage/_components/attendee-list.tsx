import { isLiveBooking } from "@/lib/bookings/rules";
import type { Attendee } from "@/lib/events/manage";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/locales";
import { MANAGE_COPY } from "@/lib/manage-copy";
import { TICKET_COPY } from "@/lib/ticket-copy";

/** Everyone who booked: name, spots, where their booking stands, paid, checked in. */
export function AttendeeList({ attendees, now, locale = DEFAULT_LOCALE }: { attendees: Attendee[]; now: Date; locale?: Locale }) {
  const copy = MANAGE_COPY[locale];
  if (attendees.length === 0) return <p className="text-base text-muted">{copy.attendeesEmpty}</p>;
  return (
    <ul className="grid divide-y divide-rule border-y border-rule">
      {attendees.map((row) => {
        // A lapsed hold no longer holds spots: it reads as cancelled.
        const status = row.status === "pending" && !isLiveBooking(row, now) ? "cancelled" : row.status;
        return (
          <li key={row.bookingId} className={`flex flex-wrap items-center justify-between gap-2 py-3 ${status === "cancelled" ? "text-muted" : ""}`}>
            <span className="grid">
              <span className="text-lg font-medium">{row.name ?? copy.unknownName}</span>
              <span className="text-base text-muted tabular-nums">{TICKET_COPY[locale].spots(row.spots)}</span>
            </span>
            <span className="flex flex-wrap gap-2 text-sm font-medium">
              <span className="rounded-full px-3 py-1 ring-1 ring-rule">{copy.status[status]}</span>
              {row.paid ? <span className="rounded-full bg-pitch/10 px-3 py-1 text-pitch">{copy.paid}</span> : null}
              {row.checkedInAt ? <span className="rounded-full bg-pitch px-3 py-1 text-paper">{copy.checkedIn}</span> : null}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
