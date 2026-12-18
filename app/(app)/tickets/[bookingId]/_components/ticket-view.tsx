import Link from "next/link";
import { redirect } from "next/navigation";
import { actionClassName } from "@/components/ui/action-styles";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { ADDIS_ABABA_ZONE_LABEL, formatShortDate, formatTime, formatTimeRange } from "@/lib/format";
import { eventPath, SIGNED_IN_ROUTES } from "@/lib/routes";
import { getLocale } from "@/lib/i18n/server";
import { TICKET_COPY } from "@/lib/ticket-copy";
import { loadTicket } from "@/lib/tickets/service";

/** The ticket: what, when, where, how many, and the QR code the host scans. */
export async function TicketView({ params }: { params: PageProps<"/tickets/[bookingId]">["params"] }) {
  const locale = await getLocale();
  const copy = TICKET_COPY[locale];
  const { bookingId } = await params;
  const user = await getSignedInUser();
  if (!user) redirect(SIGN_IN_PATH);
  const ticket = await loadTicket({ userId: user.id, bookingId });

  if (!ticket) {
    return (
      <section className="grid gap-3">
        <h1 className="font-title text-4xl">{copy.notFound.title}</h1>
        <p className="text-lg text-muted">{copy.notFound.body}</p>
        <Link href={SIGNED_IN_ROUTES.myEvents} className={actionClassName("primary", "justify-self-start")}>
          {copy.notFound.yourEvents}
        </Link>
      </section>
    );
  }

  const iso = ticket.event.startsAt.toISOString();
  return (
    <article aria-labelledby="ticket-title" className="grid gap-6">
      <div className="grid gap-1">
        <p className="text-base font-medium text-muted">{copy.title}</p>
        <h1 id="ticket-title" className="font-title text-4xl break-words">
          {ticket.event.title}
        </h1>
      </div>
      <dl className="grid grid-cols-2 gap-4 border-y border-rule py-4 text-lg">
        <div className="col-span-2">
          <dt className="sr-only">When</dt>
          <dd className="font-medium">
            <time dateTime={iso}>
              {formatShortDate(iso, locale)}, {formatTimeRange(iso, ticket.event.durationMinutes, locale)} {ADDIS_ABABA_ZONE_LABEL}
            </time>
          </dd>
        </div>
        <div>
          <dt className="sr-only">Where</dt>
          <dd>
            {ticket.event.venue}
            <span className="block text-base text-muted">{ticket.event.area}</span>
          </dd>
        </div>
        <div className="text-right">
          <dt className="sr-only">Spots</dt>
          <dd className="font-title text-3xl tabular-nums">{copy.spots(ticket.spots)}</dd>
        </div>
      </dl>

      <figure className="grid gap-3">
        <div
          role="img"
          aria-label={copy.qrLabel(ticket.event.title)}
          className="mx-auto w-full max-w-xs rounded-lg bg-white p-2 ring-1 ring-rule [&>svg]:h-auto [&>svg]:w-full"
          // The SVG comes from the qrcode library, built from our own ticket code: no user text in it.
          dangerouslySetInnerHTML={{ __html: ticket.qrSvg }}
        />
        <figcaption className="grid gap-1 text-center">
          <span className="text-base text-muted">{copy.show}</span>
          <span className="text-sm text-muted">{copy.codeLabel}</span>
          <code className="font-mono text-sm break-all select-all">{ticket.code}</code>
        </figcaption>
      </figure>

      {ticket.checkedInAt ? (
        <p className="text-lg font-medium">{copy.checkedIn(formatTime(ticket.checkedInAt.toISOString(), locale))}</p>
      ) : null}
      <Link href={eventPath(ticket.event.id)} className={actionClassName("quiet", "justify-self-start")}>
        {copy.toEvent}
      </Link>
    </article>
  );
}
