import { ADDIS_ABABA_ZONE_LABEL, formatShortDate, formatTime, formatTimeRange } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";
import { TICKET_COPY } from "@/lib/ticket-copy";
import type { TicketCardData } from "@/lib/tickets/ticket-card";

/** A ticket: what, when, where, how many, and the QR code the host scans. The same with and without internet. */
export function TicketCard({ ticket, locale }: { ticket: TicketCardData; locale: Locale }) {
  const copy = TICKET_COPY[locale];
  return (
    <article aria-labelledby="ticket-title" className="grid gap-6">
      <div className="grid gap-1">
        <p className="text-base font-medium text-muted">{copy.title}</p>
        <h1 id="ticket-title" className="font-title text-4xl break-words">
          {ticket.title}
        </h1>
      </div>
      <dl className="grid grid-cols-2 gap-4 border-y border-rule py-4 text-lg">
        <div className="col-span-2">
          <dt className="sr-only">When</dt>
          <dd className="font-medium">
            <time dateTime={ticket.startsAt}>
              {formatShortDate(ticket.startsAt, locale)}, {formatTimeRange(ticket.startsAt, ticket.durationMinutes, locale)} {ADDIS_ABABA_ZONE_LABEL}
            </time>
          </dd>
        </div>
        <div>
          <dt className="sr-only">Where</dt>
          <dd>
            {ticket.venue}
            <span className="block text-base text-muted">{ticket.area}</span>
          </dd>
        </div>
        <div className="text-right">
          <dt className="sr-only">Spots</dt>
          <dd className="font-title text-3xl tabular-nums">{copy.spots(ticket.spots)}</dd>
        </div>
      </dl>

      <figure className="grid gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- drawn from the data itself, so there is nothing to optimize. As an image, no script in it could ever run. */}
        <img
          src={`data:image/svg+xml,${encodeURIComponent(ticket.qrSvg)}`}
          alt={copy.qrLabel(ticket.title)}
          className="mx-auto aspect-square w-full max-w-xs rounded-lg bg-white p-2 ring-1 ring-rule"
        />
        <figcaption className="grid gap-1 text-center">
          <span className="text-base text-muted">{copy.show}</span>
          <span className="text-sm text-muted">{copy.codeLabel}</span>
          <code className="font-mono text-sm break-all select-all">{ticket.code}</code>
        </figcaption>
      </figure>

      {ticket.checkedInAt ? <p className="text-lg font-medium">{copy.checkedIn(formatTime(ticket.checkedInAt, locale))}</p> : null}
    </article>
  );
}
