import Link from "next/link";
import { ChangeRentalForm, CancelRentalForm } from "@/app/(partner)/partner/bookings/_components/change-rental";
import { cancelPitchBookingAction, changePitchBookingAction } from "@/app/(partner)/partner/bookings/pitch-actions";
import { BookingHistory } from "@/app/(partner)/partner/_components/booking-history";
import { DirectPayments } from "@/app/(partner)/partner/events/[eventId]/_components/direct-payment";
import { EventNote } from "@/app/(partner)/partner/events/[eventId]/_components/event-note";
import { markPaidAction, undoPaidAction } from "@/app/(partner)/partner/events/[eventId]/actions";
import { TEXT_LINK } from "@/app/auth/_components/field-styles";
import { BOOKING_HISTORY_COPY } from "@/lib/booking-history-copy";
import type { HistoryEntry } from "@/lib/bookings/history-rules";
import type { Rental } from "@/lib/bookings/rentals";
import { santimToEtb } from "@/lib/events/new-event";
import { formatEtb, formatShortDate, formatTimeRange } from "@/lib/format";
import { HAND_BOOKING_COPY } from "@/lib/hand-booking-copy";
import type { Locale } from "@/lib/i18n/locales";
import { loadSpaces, type Workspace } from "@/lib/organizations/workspace";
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
  return (
    <>
      <div className="grid gap-1">
        <Link href={partnerDayPath(day)} className={`${TEXT_LINK} mb-2 justify-self-start text-base`}>
          {words.back}
        </Link>
        <h1 className="font-title text-4xl break-words md:text-5xl">{name}</h1>
        <p className="text-lg text-muted">
          {copy.name}, {space.name}
        </p>
        <p className="text-lg tabular-nums">
          {formatShortDate(iso, locale)} · {formatTimeRange(iso, rental.durationMinutes, locale)}
        </p>
        {isCancelled ? (
          <p role="status" className="mt-2 rounded-lg bg-clay/10 px-4 py-3 text-lg font-medium">
            {words.cancelled} {HAND_BOOKING_COPY[locale].tellThem}
          </p>
        ) : null}
      </div>

      <section aria-labelledby="payment-title" className="grid gap-2">
        <h2 id="payment-title" className="text-2xl font-semibold">
          {words.payment}
        </h2>
        <p className="text-base text-muted tabular-nums">{priceSantim > 0 ? formatEtb(priceSantim, locale) : copy.day.noCharge}</p>
        {paid.length > 0 || (priceSantim > 0 && !isCancelled) ? (
          <DirectPayments
            bookingId={rental.bookingId}
            name={name}
            dueSantim={isCancelled ? 0 : priceSantim}
            payments={paid}
            markAction={markPaidAction.bind(null, id, rental.bookingId)}
            undoAction={undoPaidAction.bind(null, id)}
          />
        ) : null}
      </section>

      <section aria-labelledby="guest-title" className="grid gap-2">
        <h2 id="guest-title" className="text-2xl font-semibold">
          {words.guest}
        </h2>
        {guest.phone ? (
          <a href={`tel:${guest.phone}`} className={`${TEXT_LINK} inline-flex min-h-11 items-center justify-self-start text-lg tabular-nums`}>
            {formatPhone(guest.phone)}
          </a>
        ) : null}
        <Link href={partnerGuestPath(guest.id)} className={`${TEXT_LINK} inline-flex min-h-11 items-center justify-self-start text-base`}>
          {words.seeGuest}
        </Link>
      </section>

      {isCancelled ? null : (
        <section aria-labelledby="change-title" className="grid gap-5">
          <h2 id="change-title" className="text-2xl font-semibold">
            {words.changeTitle}
          </h2>
          <ChangeRentalForm
            action={changePitchBookingAction.bind(null, id, iso)}
            spaces={spaces.map(({ id: spaceId, name: pitch, hourlyRateSantim }) => ({ id: spaceId, name: pitch, hourlyRateSantim }))}
            start={{ spaceId: space.id, date: day, time: addisAbabaTime(rental.startsAt), minutes: String(rental.durationMinutes), price: santimToEtb(priceSantim) }}
          />
        </section>
      )}

      <EventNote eventId={id} organizationId={workspace.organizationId} locale={locale} />

      {history.length > 0 ? (
        <section aria-labelledby="history-title" className="grid gap-3">
          <h2 id="history-title" className="text-2xl font-semibold">
            {BOOKING_HISTORY_COPY[locale].title}
          </h2>
          <BookingHistory entries={history} locale={locale} />
        </section>
      ) : null}

      {isCancelled ? null : (
        <section aria-labelledby="cancel-title" className="grid gap-3">
          <h2 id="cancel-title" className="text-2xl font-semibold">
            {words.cancelTitle}
          </h2>
          <p className="max-w-prose text-base text-muted">
            {words.cancelBody} {HAND_BOOKING_COPY[locale].tellThem}
          </p>
          <CancelRentalForm action={cancelPitchBookingAction.bind(null, id)} />
        </section>
      )}
    </>
  );
}
