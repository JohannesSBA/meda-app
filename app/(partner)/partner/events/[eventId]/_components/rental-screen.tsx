import Link from "next/link";
import { ChangeRentalForm, CancelRentalForm } from "@/app/(partner)/partner/bookings/_components/change-rental";
import { cancelPitchBookingAction, changePitchBookingAction } from "@/app/(partner)/partner/bookings/pitch-actions";
import { BookingHistory } from "@/app/(partner)/partner/_components/booking-history";
import { DirectPayments } from "@/app/(partner)/partner/events/[eventId]/_components/direct-payment";
import { EventNote } from "@/app/(partner)/partner/events/[eventId]/_components/event-note";
import { markPaidAction, undoPaidAction } from "@/app/(partner)/partner/events/[eventId]/actions";
import { BackLink } from "@/components/ui/back-link";
import { LeadCard } from "@/components/ui/lead-card";
import { TEXT_LINK } from "@/components/ui/link-styles";
import { MenuSection } from "@/components/ui/menu-section";
import { BOOKING_HISTORY_COPY } from "@/lib/booking-history-copy";
import type { HistoryEntry } from "@/lib/bookings/history-rules";
import type { Rental } from "@/lib/bookings/rentals";
import { DIRECT_PAYMENT_COPY } from "@/lib/direct-payment-copy";
import { santimToEtb } from "@/lib/events/new-event";
import { formatEtb, formatShortDate, formatTimeRange } from "@/lib/format";
import { HAND_BOOKING_COPY } from "@/lib/hand-booking-copy";
import type { Locale } from "@/lib/i18n/locales";
import { MANAGE_COPY } from "@/lib/manage-copy";
import { loadSpaces, type Workspace } from "@/lib/organizations/workspace";
import { sumPayments } from "@/lib/payments/direct-rules";
import { formatPhone } from "@/lib/people/phone";
import { PITCH_BOOKING_COPY } from "@/lib/pitch-booking-copy";
import { partnerDayPath, partnerGuestPath } from "@/lib/routes";
import { addisAbabaDate, addisAbabaTime } from "@/lib/time";

/** One pitch booked by one guest (MED-61): who has it, what they paid, and everything to change it. */
export async function RentalScreen({ rental, history, workspace, locale }: { rental: Rental; history: readonly HistoryEntry[]; workspace: Workspace; locale: Locale }) {
  const copy = PITCH_BOOKING_COPY[locale];
  const words = copy.screen;
  const { id, space, guest, priceSantim, paid } = rental;
  const name = guest.name ?? copy.unknownGuest;
  const iso = rental.startsAt.toISOString();
  const day = addisAbabaDate(rental.startsAt);
  const isCancelled = rental.cancelledAt !== null;
  // The pitch it's on stays a choice after it was retired, to change only the price.
  const spaces = isCancelled ? [] : (await loadSpaces(workspace.organizationId)).filter(({ id: spaceId, retiredAt }) => !retiredAt || spaceId === space.id);
  const dueSantim = isCancelled ? 0 : priceSantim;
  const leftSantim = Math.max(0, dueSantim - sumPayments(paid));
  const tellThem = HAND_BOOKING_COPY[locale].tellThem;
  return (
    <>
      <header className="grid gap-1">
        <BackLink href={partnerDayPath(day)}>{words.back}</BackLink>
        <h1 className="font-title text-4xl break-words md:text-5xl">{name}</h1>
        <p className="text-lg font-semibold tabular-nums">
          {formatShortDate(iso, locale)}, {formatTimeRange(iso, rental.durationMinutes, locale)}
        </p>
        <p className="text-base text-muted">
          {copy.name}, {space.name}
        </p>
        {isCancelled ? (
          <p role="status" className="mt-2 rounded-lg bg-clay/10 px-4 py-3 text-lg font-medium">
            {words.cancelled} {tellThem}
          </p>
        ) : null}
      </header>

      <LeadCard labelledBy="payment-title">
        <div className="grid gap-1">
          <h2 id="payment-title" className="text-base text-muted">
            {words.payment}
          </h2>
          {isCancelled ? null : (
            <p className={`font-title text-4xl tabular-nums ${leftSantim > 0 ? "" : "text-good"}`}>
              {priceSantim === 0 ? copy.day.noCharge : leftSantim > 0 ? DIRECT_PAYMENT_COPY[locale].toPay(formatEtb(leftSantim, locale)) : MANAGE_COPY[locale].paid}
            </p>
          )}
          {priceSantim > 0 && (isCancelled || (paid.length > 0 && leftSantim > 0)) ? <p className="text-base text-muted tabular-nums">{words.price(formatEtb(priceSantim, locale))}</p> : null}
        </div>
        {paid.length > 0 || dueSantim > 0 ? (
          <DirectPayments
            bookingId={rental.bookingId}
            name={name}
            dueSantim={dueSantim}
            payments={paid}
            markAction={markPaidAction.bind(null, id, rental.bookingId)}
            undoAction={undoPaidAction.bind(null, id)}
          />
        ) : null}
      </LeadCard>

      <section aria-labelledby="guest-title" className="grid gap-1">
        <h2 id="guest-title" className="text-lg font-semibold">
          {words.guest}
        </h2>
        <p className="flex flex-wrap gap-x-6">
          {guest.phone ? (
            <a href={`tel:${guest.phone}`} className={`${TEXT_LINK} inline-flex min-h-11 items-center text-base tabular-nums`}>
              {formatPhone(guest.phone)}
            </a>
          ) : null}
          <Link href={partnerGuestPath(guest.id)} className={`${TEXT_LINK} inline-flex min-h-11 items-center text-base`}>
            {words.seeGuest}
          </Link>
        </p>
      </section>

      <div className="border-t border-rule">
        {isCancelled ? null : (
          <MenuSection id="change-title" title={words.changeTitle}>
            <ChangeRentalForm
              action={changePitchBookingAction.bind(null, id, iso)}
              spaces={spaces.map(({ id: spaceId, name: pitch, hourlyRateSantim }) => ({ id: spaceId, name: pitch, hourlyRateSantim }))}
              start={{ spaceId: space.id, date: day, time: addisAbabaTime(rental.startsAt), minutes: String(rental.durationMinutes), price: santimToEtb(priceSantim) }}
            />
          </MenuSection>
        )}

        <EventNote eventId={id} organizationId={workspace.organizationId} locale={locale} />

        {history.length > 0 ? (
          <MenuSection id="history-title" title={BOOKING_HISTORY_COPY[locale].title}>
            <BookingHistory entries={history} locale={locale} />
          </MenuSection>
        ) : null}

        {isCancelled ? null : (
          <MenuSection id="cancel-title" title={words.cancelTitle}>
            <p className="max-w-prose text-base text-muted">
              {words.cancelBody} {tellThem}
            </p>
            <CancelRentalForm action={cancelPitchBookingAction.bind(null, id)} />
          </MenuSection>
        )}
      </div>
    </>
  );
}
