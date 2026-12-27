import { FeatureGate } from "@/components/feature-flags/provider";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { cancelEventAction, editEventAction, messageGuestsAction } from "@/app/(app)/events/[eventId]/manage/actions";
import { AttendeeList } from "@/app/(app)/events/[eventId]/manage/_components/attendee-list";
import { CancelEventForm } from "@/app/(app)/events/[eventId]/manage/_components/cancel-event-form";
import { MessageGuestsForm } from "@/app/(app)/events/[eventId]/manage/_components/message-guests-form";
import { AddBookingForm } from "@/app/(partner)/partner/events/[eventId]/_components/add-booking-form";
import { ChangeBooking } from "@/app/(partner)/partner/events/[eventId]/_components/change-booking";
import { BookingHistory } from "@/app/(partner)/partner/_components/booking-history";
import { DirectPayments, PaidDirectly } from "@/app/(partner)/partner/events/[eventId]/_components/direct-payment";
import { addBookingAction, cancelBookingAction, changeSpotsAction, markPaidAction, undoPaidAction } from "@/app/(partner)/partner/events/[eventId]/actions";
import { NewEventForm } from "@/app/(app)/events/new/_components/new-event-form";
import { makeCoverAction, removePictureAction, uploadPictureAction } from "@/app/(app)/_actions/pictures";
import { GalleryEditor } from "@/app/(app)/_components/gallery-editor";
import { CopyLink } from "@/components/ui/copy-link";
import { mapTiles } from "@/lib/maps/tiles";
import { actionClassName } from "@/components/ui/action-styles";
import { appUrl } from "@/lib/app-url";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { isLiveBooking } from "@/lib/bookings/rules";
import { DIRECT_PAYMENT_COPY } from "@/lib/direct-payment-copy";
import { HOST_MESSAGE_MAX } from "@/lib/events/emails";
import { onlinePriceSantim } from "@/lib/events/payment";
import { eventFormValues } from "@/lib/events/manage-rules";
import { hasFinished, hasStarted } from "@/lib/events/rules";
import type { Attendee } from "@/lib/events/manage";
import { loadManageView } from "@/lib/events/service";
import { featureEnabled } from "@/lib/feature-flags/service";
import { HAND_BOOKING_COPY } from "@/lib/hand-booking-copy";
import { getLocale } from "@/lib/i18n/server";
import { MANAGE_COPY } from "@/lib/manage-copy";
import { isPublicSideOpen } from "@/lib/public-side";
import { checkInPath, eventPath, partnerSeriesPath, SIGNED_IN_ROUTES } from "@/lib/routes";
import { describePattern, SERIES_COPY } from "@/lib/series-copy";
import { repeatValues } from "@/lib/series/form";
import { isLeftOver, patternFrom } from "@/lib/series/rules";
import { formatEtb, formatShortDate, formatTimeRange } from "@/lib/format";
import { BOOKING_HISTORY_COPY } from "@/lib/booking-history-copy";
import { dueToPartnerSantim, sumPayments } from "@/lib/payments/direct-rules";
import { loadHostEarnings } from "@/lib/payouts/service";
import { addisAbabaDate } from "@/lib/time";
import { PICTURES_COPY } from "@/lib/pictures-copy";
import type { PictureOwner } from "@/lib/pictures/rules";
import { loadPictures, picturesEnabled } from "@/lib/pictures/service";

const BACK =
  "justify-self-start rounded-sm text-base font-semibold text-clay underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

type ManagePaths = { back: (eventId: string) => string; checkIn: (eventId: string) => string; /** Where the bank account is added. */ payouts: string };
const HOST_PATHS: ManagePaths = { back: eventPath, checkIn: checkInPath, payouts: `${SIGNED_IN_ROUTES.settings}#settings-payouts-title` };

/**
 * Loads the event for whoever runs it; anyone else gets the not-found screen. The partner workspace
 * (MED-18) shows it too, with its own `paths`, its own way back, and the money only to those who see the reports.
 */
export async function ManageScreen({
  params,
  paths = HOST_PATHS,
  backLabel,
  showsMoney = true,
  byHand,
  extraAction,
  notes,
}: {
  params: Promise<{ eventId: string }>;
  paths?: ManagePaths;
  backLabel?: string;
  showsMoney?: boolean;
  /** Set for a partner's team, who can make bookings by hand (MED-34). A paused partner can only change what's there. */
  byHand?: { canAdd: boolean };
  /** Beside the title. */
  extraAction?: ReactNode;
  /** After who is coming. */
  notes?: ReactNode;
}) {
  const { eventId } = await params;
  const user = await getSignedInUser();
  if (!user) redirect(SIGN_IN_PATH);
  const now = new Date();
  const view = await loadManageView({ eventId, hostId: user.id, now });
  if (!view) notFound();

  const { event, canChangeEvent, attendees, spotsTaken, paymentsWithoutBooking, series, spaces, history } = view;
  const space = spaces.find(({ id }) => id === event.spaceId);
  const owner: PictureOwner = { kind: "event", id: event.id };
  const [locale, money, pictures, canRepeat, isPublicOpen] = await Promise.all([getLocale(), loadHostEarnings({ event, hostId: event.organizerId ?? user.id, now }), loadPictures(owner), featureEnabled("recurring_events"), isPublicSideOpen()]);
  /** How the series goes on from this date, when the later ones can change with it (MED-54). */
  const followed = series && event.seriesDate && !isLeftOver(series, event.seriesDate) ? patternFrom(series, event.seriesDate) : null;
  const copy = MANAGE_COPY[locale];
  const isAhead = !event.cancelledAt && !hasStarted(event, now);
  /** A partner's receptionist sees who's coming, but doesn't change the event (MED-64). */
  const editable = isAhead && canChangeEvent;
  const canChangeBookings = byHand !== undefined && !event.cancelledAt && !hasFinished(event, now);
  const words = HAND_BOOKING_COPY[locale];
  const live = attendees.filter((row) => isLiveBooking(row, now));
  const hasReachableGuests = live.some((row) => row.userId !== null);
  const directWords = DIRECT_PAYMENT_COPY[locale];
  /** What the guest pays the partner: nothing for a booking that ended, or one paid through Chapa. */
  const dueSantim = (row: Attendee) => (isLiveBooking(row, now) && !row.paid ? dueToPartnerSantim(event, { contactId: row.contact?.id ?? null, spots: row.spots }) : 0);
  const receivedSantim = sumPayments([...attendees.flatMap((row) => row.direct), ...paymentsWithoutBooking]);
  const toPaySantim = attendees.reduce((sum, row) => sum + Math.max(0, dueSantim(row) - sumPayments(row.direct)), 0);
  // Cancelling the event ended everyone's booking, and the ones added by hand still need a call.
  const handNote = (event.cancelledAt ? attendees : live).some((row) => row.contact) ? <p className="max-w-prose text-base font-medium">{words.tellThem}</p> : null;

  return (
    <>
      <div className="grid gap-1">
        <Link href={paths.back(eventId)} className={BACK}>
          {backLabel ?? copy.back}
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-title text-4xl md:text-5xl">{copy.title}</h1>
          {extraAction}
        </div>
        <p className="text-lg text-muted">{event.title}</p>
        <p className="text-base text-muted tabular-nums">
          {formatShortDate(event.startsAt.toISOString(), locale)} · {formatTimeRange(event.startsAt.toISOString(), event.durationMinutes, locale)}
          {space ? ` · ${space.name}` : null}
        </p>
        {event.cancelledAt ? (
          <p role="status" className="mt-2 rounded-lg bg-clay/10 px-4 py-3 text-lg font-medium">
            {copy.cancelledNotice}
          </p>
        ) : null}
        {event.cancelledAt ? handNote : null}
      </div>

      {series ? (
        <section aria-labelledby="series-title" className="grid gap-1">
          <h2 id="series-title" className="text-2xl font-semibold">
            {SERIES_COPY[locale].event.title}
          </h2>
          <p className="text-base">{describePattern(series, locale)}</p>
          {editable && !followed ? <p className="max-w-prose text-base font-medium">{SERIES_COPY[locale].event.leftOver}</p> : null}
          <Link href={partnerSeriesPath(series.id)} className={BACK}>
            {SERIES_COPY[locale].event.seeAll}
          </Link>
        </section>
      ) : null}

      {/* Partners never see the public page, so this is where they get its link (MED-19). There is none while the public side is off. */}
      {event.organizationId && isAhead && isPublicOpen ? (
        <section aria-labelledby="share-title" className="grid gap-3">
          <h2 id="share-title" className="text-2xl font-semibold">
            {copy.share.title}
          </h2>
          <p className="max-w-prose text-base text-muted">{copy.share[event.visibility]}</p>
          {event.visibility === "private" ? null : <CopyLink id="event-link" url={appUrl(eventPath(eventId))} words={copy.share} />}
        </section>
      ) : null}

      <section aria-labelledby="attendees-title" className="grid gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="grid gap-1">
            <h2 id="attendees-title" className="text-2xl font-semibold">
              {copy.attendeesTitle}
            </h2>
            <p className="text-base text-muted tabular-nums">{copy.attendeesCount(spotsTaken, event.capacity)}</p>
          </div>
          {event.cancelledAt ? null : (
            <Link href={paths.checkIn(eventId)} className={actionClassName("quiet")}>
              {copy.checkIn}
            </Link>
          )}
        </div>
        {canChangeBookings && byHand.canAdd ? (
          <details className="rounded-lg border border-rule px-4 py-2">
            <summary className="min-h-11 cursor-pointer content-center text-lg font-semibold">{words.add}</summary>
            <div className="py-3">
              <AddBookingForm action={addBookingAction.bind(null, eventId)} />
            </div>
          </details>
        ) : null}
        <AttendeeList
          attendees={attendees}
          now={now}
          locale={locale}
          renderControls={
            byHand
              ? (row) => (
                  <>
                    {row.direct.length > 0 || dueSantim(row) > 0 ? (
                      <DirectPayments
                        bookingId={row.bookingId}
                        name={row.name ?? copy.unknownName}
                        dueSantim={dueSantim(row)}
                        payments={row.direct}
                        markAction={markPaidAction.bind(null, eventId, row.bookingId)}
                        undoAction={undoPaidAction.bind(null, eventId)}
                      />
                    ) : null}
                    {canChangeBookings && row.contact && isLiveBooking(row, now) ? (
                      <ChangeBooking
                        bookingId={row.bookingId}
                        name={row.name ?? copy.unknownName}
                        spots={row.spots}
                        canCancel={row.checkedInAt === null}
                        changeAction={changeSpotsAction.bind(null, eventId, row.bookingId)}
                        cancelAction={cancelBookingAction.bind(null, eventId, row.bookingId)}
                      />
                    ) : null}
                    {history.has(row.bookingId) ? (
                      <details className="w-full">
                        <summary aria-label={BOOKING_HISTORY_COPY[locale].historyOf(row.name ?? copy.unknownName)} className="min-h-11 w-fit cursor-pointer content-center text-base font-semibold text-clay">
                          {BOOKING_HISTORY_COPY[locale].title}
                        </summary>
                        <div className="py-2">
                          <BookingHistory entries={history.get(row.bookingId) ?? []} locale={locale} />
                        </div>
                      </details>
                    ) : null}
                  </>
                )
              : undefined
          }
        />
        {byHand && paymentsWithoutBooking.length > 0 ? (
          <div className="grid gap-2">
            <h3 className="text-lg font-semibold">{directWords.deletedAccounts}</h3>
            <ul className="divide-y divide-rule border-y border-rule">
              {paymentsWithoutBooking.map((payment) => (
                <li key={payment.id} className="py-3">
                  <PaidDirectly name={directWords.deletedAccount} note={directWords.gaveBack} paid={payment} undoAction={undoPaidAction.bind(null, eventId)} />
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      {notes}

      {showsMoney && (event.payment === "direct" || receivedSantim > 0 || toPaySantim > 0) ? (
        <section aria-labelledby="direct-title" className="grid gap-4">
          <h2 id="direct-title" className="text-2xl font-semibold">
            {directWords.totals.title}
          </h2>
          <dl className="grid grid-cols-2 gap-x-8 gap-y-3 md:grid-cols-4">
            {[
              [directWords.totals.received, receivedSantim] as const,
              [directWords.totals.toPay, toPaySantim] as const,
            ].map(([label, santim]) => (
              <div key={label} className="grid gap-0.5">
                <dt className="text-sm text-muted">{label}</dt>
                <dd className="text-xl font-semibold tabular-nums">{santim > 0 ? formatEtb(santim, locale) : directWords.totals.none}</dd>
              </div>
            ))}
          </dl>
          <p className="max-w-prose text-base text-muted">{directWords.totals.note}</p>
        </section>
      ) : null}

      {showsMoney && (onlinePriceSantim(event) > 0 || money.earnings.paidSantim > 0 || money.earnings.refundsSantim > 0 || money.earnings.refundedSantim > 0) ? (
        <section aria-labelledby="earnings-title" className="grid gap-4">
          <h2 id="earnings-title" className="text-2xl font-semibold">
            {copy.earnings.title}
          </h2>
          <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2 md:grid-cols-4">
            {/* The fee is what was recorded at each checkout, so it carries no rate: the rate may have changed since. */}
            {[
              [copy.earnings.paid, money.earnings.paidSantim],
              [copy.earnings.fee, money.earnings.feeSantim],
              [copy.earnings.yours, money.earnings.hostSantim],
              [copy.earnings.refunds, money.earnings.refundsSantim],
              ...(money.earnings.refundedSantim > 0 ? [[copy.earnings.refunded, money.earnings.refundedSantim] as const] : []),
            ].map(([label, santim]) => (
              <div key={label} className="grid gap-0.5">
                <dt className="text-sm text-muted">{label}</dt>
                <dd className="text-xl font-semibold tabular-nums">{formatEtb(Number(santim), locale)}</dd>
              </div>
            ))}
          </dl>
          {money.payout ? <p className="max-w-prose text-base">{copy.earnings.payout(money.payout, formatEtb(money.earnings.owedByMedaSantim, locale), locale)}</p> : null}
          {money.hasPayoutAccount ? null : (
            <FeatureGate feature="chapa_payments"><div className="grid gap-2">
              <p className="max-w-prose text-base text-muted">{copy.earnings.noAccount}</p>
              <Link href={paths.payouts} className={BACK}>
                {copy.earnings.addAccount}
              </Link>
            </div></FeatureGate>
          )}
        </section>
      ) : null}

      {editable && hasReachableGuests ? (
        <section aria-labelledby="message-title" className="grid gap-3">
          <h2 id="message-title" className="text-2xl font-semibold">
            {copy.messageTitle}
          </h2>
          {handNote}
          <MessageGuestsForm action={messageGuestsAction.bind(null, eventId)} max={HOST_MESSAGE_MAX} />
        </section>
      ) : null}

      {event.cancelledAt || !canChangeEvent ? null : (
        <section aria-labelledby="pictures-title" className="grid gap-3">
          <h2 id="pictures-title" className="text-2xl font-semibold">
            {PICTURES_COPY[locale].title}
          </h2>
          <GalleryEditor
            pictures={pictures}
            enabled={picturesEnabled()}
            hint={PICTURES_COPY[locale].eventHint}
            uploadAction={uploadPictureAction.bind(null, owner)}
            removeAction={removePictureAction.bind(null, owner)}
            coverAction={makeCoverAction.bind(null, owner)}
          />
        </section>
      )}

      {editable ? (
        <section aria-labelledby="edit-title" className="grid gap-4">
          <div className="grid gap-1">
            <h2 id="edit-title" className="text-2xl font-semibold">
              {copy.editTitle}
            </h2>
            <p className="text-base text-muted">{copy.editNote}</p>
            {handNote}
          </div>
          <NewEventForm
            action={editEventAction.bind(null, eventId)}
            tiles={mapTiles()}
            minDate={addisAbabaDate(now)}
            initial={eventFormValues(event)}
            submitLabels={copy.save}
            visibility={event.organizationId ? event.visibility : undefined}
            spaces={spaces.filter(({ retiredAt }) => !retiredAt)}
            canChooseVisibility={isPublicOpen}
            series={followed ? { repeat: canRepeat ? repeatValues(followed) : undefined } : undefined}
          />
        </section>
      ) : null}

      {editable ? (
        <section aria-labelledby="cancel-title" className="grid gap-3 border-t border-rule pt-8">
          <h2 id="cancel-title" className="text-2xl font-semibold">
            {copy.cancelTitle}
          </h2>
          <p className="max-w-prose text-base text-muted">{event.payment === "direct" ? directWords.cancelBody : copy.cancelBody}</p>
          {receivedSantim > 0 ? <p className="max-w-prose text-base font-medium">{directWords.cancelGiveBack}</p> : null}
          {handNote}
          <CancelEventForm action={cancelEventAction.bind(null, eventId)} inSeries={followed !== null} />
        </section>
      ) : null}
    </>
  );
}
