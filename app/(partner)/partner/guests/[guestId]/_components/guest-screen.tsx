import Link from "next/link";
import { notFound } from "next/navigation";
import { listHref } from "@/app/(partner)/partner/_components/lists";
import { EditGuest } from "@/app/(partner)/partner/guests/[guestId]/_components/edit-guest";
import { editGuestAction, eraseGuestAction } from "@/app/(partner)/partner/guests/[guestId]/actions";
import { BackLink } from "@/components/ui/back-link";
import { LeadCard } from "@/components/ui/lead-card";
import { TEXT_LINK } from "@/components/ui/link-styles";
import { ListRow } from "@/components/ui/list-row";
import { Pager } from "@/components/ui/pager";
import { bookingStatus } from "@/lib/bookings/rules";
import { DIRECT_PAYMENT_COPY } from "@/lib/direct-payment-copy";
import { formatDay, formatEtb, formatTime } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";
import { getLocale } from "@/lib/i18n/server";
import { MANAGE_COPY } from "@/lib/manage-copy";
import type { GuestBooking, GuestDetails } from "@/lib/organizations/guest-queries";
import { may } from "@/lib/organizations/rules";
import { loadWorkspaceGuest, requireWorkspace } from "@/lib/organizations/workspace";
import { parsePage, type Page } from "@/lib/pagination";
import { PARTNER_GUESTS_COPY } from "@/lib/partner-guests-copy";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { formatPhone } from "@/lib/people/phone";
import { slotName } from "@/lib/pitch-booking-copy";
import { PARTNER_ROUTES, partnerEventPath, partnerGuestPath } from "@/lib/routes";
import { addisAbabaDate } from "@/lib/time";

function Totals({ guest, showsMoney, locale }: { guest: GuestDetails; showsMoney: boolean; locale: Locale }) {
  const { totals, noShowNote } = PARTNER_GUESTS_COPY[locale].guest;
  const figures = [
    [totals.bookings, guest.events],
    [totals.arrived, guest.arrived],
    [totals.noShows, guest.noShows],
    ...(showsMoney ? [[totals.paid, guest.paidSantim > 0 ? formatEtb(guest.paidSantim, locale) : totals.nothing]] : []),
  ];
  return (
    <LeadCard labelledBy="guest-name">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:auto-cols-fr sm:grid-flow-col sm:grid-cols-none">
        {figures.map(([label, value]) => (
          <div key={label}>
            <dt className="text-base text-muted">{label}</dt>
            <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {guest.noShows > 0 ? <p className="text-sm text-muted">{noShowNote}</p> : null}
    </LeadCard>
  );
}

const REACH = `${TEXT_LINK} tap-area justify-self-start text-lg`;

/** How to reach the guest and what the team noted, or why there's nothing here to change. */
function Contact({ guest: { contact }, locale }: { guest: GuestDetails; locale: Locale }) {
  const copy = PARTNER_GUESTS_COPY[locale].guest;
  if (!contact) return <p className="max-w-prose text-base text-muted">{copy.ownAccount}</p>;
  const { name, phone, email, notes } = contact;
  if (name === null) return <p className="max-w-prose text-base text-muted">{copy.erasedNote}</p>;
  if (!phone && !email && !notes) return <p className="text-base text-muted">{copy.noDetails}</p>;
  return (
    <>
      {phone ? (
        <a href={`tel:${phone}`} className={`${REACH} tabular-nums`}>
          {formatPhone(phone)}
        </a>
      ) : null}
      {email ? (
        <a href={`mailto:${email}`} className={`${REACH} break-all`}>
          {email}
        </a>
      ) : null}
      {notes ? <p className="max-w-prose text-base break-words whitespace-pre-line">{notes}</p> : null}
    </>
  );
}

/** What was paid for a booking, or that nothing was. Null when there is nothing to say. */
function paymentText(booking: GuestBooking, isCancelled: boolean, locale: Locale): string | null {
  const copy = PARTNER_GUESTS_COPY[locale].guest;
  if (booking.paidSantim > 0) {
    const amount = formatEtb(booking.paidSantim, locale);
    if (booking.recorded.length === 0) return copy.paidOnline(amount);
    const words = DIRECT_PAYMENT_COPY[locale];
    const [{ method }] = booking.recorded;
    return booking.recorded.every((payment) => payment.method === method) ? words.paid(amount, method) : words.paidInParts(amount);
  }
  return booking.event.priceSantim > 0 && !isCancelled ? copy.notPaid : null;
}

function History({ bookings, path, now, locale }: { bookings: Page<GuestBooking>; path: string; now: Date; locale: Locale }) {
  const copy = PARTNER_GUESTS_COPY[locale].guest;
  const manage = MANAGE_COPY[locale];
  if (bookings.items.length === 0) {
    return (
      <p className="text-base">
        {copy.pastEnd(bookings.page)}.{" "}
        <Link href={path} className={TEXT_LINK}>
          {copy.firstPage}
        </Link>
      </p>
    );
  }
  return (
    <>
      <ul className="border-t border-rule">
        {bookings.items.map((booking) => {
          const { event } = booking;
          const status = bookingStatus(booking, now);
          const isOff = status === "cancelled";
          const payment = paymentText(booking, isOff, locale);
          const when = `${formatDay(addisAbabaDate(event.startsAt), locale)}, ${formatTime(event.startsAt.toISOString(), locale)}`;
          return (
            <ListRow
              key={booking.id}
              title={<span className={isOff ? "text-muted" : undefined}>{slotName(event, locale)}</span>}
              href={partnerEventPath(event.id)}
              detail={
                <>
                  <span className="block">{event.isRental ? when : `${when} · ${PARTNER_WORKSPACE_COPY[locale].spots(booking.spots)}`}</span>
                  {payment ? <span className={`block tabular-nums ${booking.paidSantim > 0 ? "" : "font-semibold text-clay"}`}>{payment}</span> : null}
                </>
              }
              value={<span className={isOff ? "font-normal text-muted" : undefined}>{booking.checkedInAt ? manage.checkedIn : booking.noShow ? copy.noShow : manage.status[status]}</span>}
            />
          );
        })}
      </ul>
      <Pager page={bookings} hrefFor={(page) => listHref(path, { page })} locale={locale} />
    </>
  );
}

type GuestScreenProps = Pick<PageProps<"/partner/guests/[guestId]">, "params" | "searchParams">;

/** Who a guest is to the partner: how often they came, every event they booked and, for those who see totals, what they paid in all. */
export async function GuestScreen({ params, searchParams }: GuestScreenProps) {
  const [{ guestId }, query, workspace, locale] = await Promise.all([params, searchParams, requireWorkspace("takeBookings"), getLocale()]);
  const now = new Date();
  const found = await loadWorkspaceGuest({ organizationId: workspace.organizationId, guestId, page: parsePage(query.page), now });
  if (!found) notFound();
  const { guest, bookings } = found;
  const { contact } = guest;
  const copy = PARTNER_GUESTS_COPY[locale];
  return (
    <>
      <div className="grid gap-3">
        <BackLink href={PARTNER_ROUTES.guests}>{copy.guest.back}</BackLink>
        <h1 id="guest-name" className="font-title text-4xl break-words md:text-5xl">
          {guest.name ?? (guest.contactId ? copy.erased : MANAGE_COPY[locale].unknownName)}
        </h1>
        <Contact guest={guest} locale={locale} />
      </div>
      <Totals guest={guest} showsMoney={may(workspace, "seeReports")} locale={locale} />
      <section aria-labelledby="guest-history-title" className="grid gap-3">
        <h2 id="guest-history-title" className="text-xl font-semibold">
          {copy.guest.history}
        </h2>
        <History bookings={bookings} path={partnerGuestPath(guest.id)} now={now} locale={locale} />
      </section>
      {contact && contact.name !== null ? (
        <EditGuest
          saved={{ name: contact.name, phone: contact.phone ? formatPhone(contact.phone) : "", email: contact.email ?? "", notes: contact.notes ?? "" }}
          editAction={editGuestAction.bind(null, contact.id)}
          eraseAction={eraseGuestAction.bind(null, contact.id)}
        />
      ) : null}
    </>
  );
}
