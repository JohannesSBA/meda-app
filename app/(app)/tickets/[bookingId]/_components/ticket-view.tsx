import Link from "next/link";
import { redirect } from "next/navigation";
import { KeepTicket } from "@/app/(app)/tickets/[bookingId]/_components/keep-ticket";
import { TicketCard } from "@/components/tickets/ticket-card";
import { actionClassName } from "@/components/ui/action-styles";
import { getSignedInSession, SIGN_IN_PATH } from "@/lib/auth/server";
import { eventEndsAt } from "@/lib/events/rules";
import { eventPath, SIGNED_IN_ROUTES } from "@/lib/routes";
import { getLocale } from "@/lib/i18n/server";
import { TICKET_COPY } from "@/lib/ticket-copy";
import { loadTicket } from "@/lib/tickets/service";
import type { TicketCardData } from "@/lib/tickets/ticket-card";

/** The ticket: what, when, where, how many, and the QR code the host scans. */
export async function TicketView({ params }: { params: PageProps<"/tickets/[bookingId]">["params"] }) {
  const locale = await getLocale();
  const copy = TICKET_COPY[locale];
  const { bookingId } = await params;
  const session = await getSignedInSession();
  if (!session) redirect(SIGN_IN_PATH);
  const ticket = await loadTicket({ userId: session.user.id, bookingId });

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

  const { event } = ticket;
  const card: TicketCardData = {
    bookingId,
    code: ticket.code,
    qrSvg: ticket.qrSvg,
    spots: ticket.spots,
    checkedInAt: ticket.checkedInAt?.toISOString() ?? null,
    title: event.title,
    venue: event.venue,
    area: event.area,
    startsAt: event.startsAt.toISOString(),
    durationMinutes: event.durationMinutes,
  };
  return (
    <>
      <TicketCard ticket={card} locale={locale} />
      {/* An admin viewing Meda as this person takes nothing of theirs along. */}
      {session.impersonatedBy ? null : <KeepTicket saved={{ owner: session.user.id, locale, endsAt: eventEndsAt(event).getTime(), ticket: card }} />}
      <Link href={eventPath(event.id)} className={actionClassName("quiet", "justify-self-start")}>
        {copy.toEvent}
      </Link>
    </>
  );
}
