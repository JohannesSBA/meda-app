import { FeatureGate } from "@/components/feature-flags/provider";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { cancelEventAction, editEventAction, messageGuestsAction } from "@/app/(app)/events/[eventId]/manage/actions";
import { AttendeeList } from "@/app/(app)/events/[eventId]/manage/_components/attendee-list";
import { BookedCard } from "@/app/(app)/events/[eventId]/manage/_components/booked-card";
import { CancelEventForm } from "@/app/(app)/events/[eventId]/manage/_components/cancel-event-form";
import { MoneyTotals } from "@/app/(app)/events/[eventId]/manage/_components/money-totals";
import { ShareButton } from "@/app/(app)/events/[eventId]/manage/_components/share-button";
import { MessageGuestsForm } from "@/app/(app)/events/[eventId]/manage/_components/message-guests-form";
import { ChangeBooking } from "@/app/(partner)/partner/events/[eventId]/_components/change-booking";
import { BookingHistory } from "@/app/(partner)/partner/_components/booking-history";
import { DirectPayments, PaidDirectly } from "@/app/(partner)/partner/events/[eventId]/_components/direct-payment";
import { cancelBookingAction, changeSpotsAction, markPaidAction, undoPaidAction } from "@/app/(partner)/partner/events/[eventId]/actions";
import { NewEventForm } from "@/app/(app)/events/new/_components/new-event-form";
import { makeCoverAction, removePictureAction, uploadPictureAction } from "@/app/(app)/_actions/pictures";
import { GalleryEditor } from "@/app/(app)/_components/gallery-editor";
import { ActionDock } from "@/components/ui/action-dock";
import { mapTiles } from "@/lib/maps/tiles";
import { actionClassName } from "@/components/ui/action-styles";
import { BackLink } from "@/components/ui/back-link";
import { LONE_LINK } from "@/components/ui/link-styles";
import { MenuSection } from "@/components/ui/menu-section";
import { appUrl } from "@/lib/app-url";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { isLiveBooking } from "@/lib/bookings/rules";
import { DIRECT_PAYMENT_COPY } from "@/lib/direct-payment-copy";
import { EVENT_FORM_COPY } from "@/lib/event-form-copy";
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
import { checkInPath, copyEventPath, eventPath, partnerAddBookingPath, partnerSeriesPath, SIGNED_IN_ROUTES } from "@/lib/routes";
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
  canDuplicate = false,
  notes,
}: {
  params: Promise<{ eventId: string }>;
  paths?: ManagePaths;
  backLabel?: string;
  showsMoney?: boolean;
  /** Set for a partner's team, who can make bookings by hand (MED-34). A paused partner can only change what's there. */
  byHand?: { canAdd: boolean };
  /** Offers a new event that starts as a copy of this one (MED-57). */
  canDuplicate?: boolean;
  /** One more line of the menu. */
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
  const leftSantim = (row: Attendee) => Math.max(0, dueSantim(row) - sumPayments(row.direct));
  const receivedSantim = sumPayments([...attendees.flatMap((row) => row.direct), ...paymentsWithoutBooking]);
  const toPaySantim = attendees.reduce((sum, row) => sum + leftSantim(row), 0);
  // Cancelling the event ended everyone's booking, and the ones added by hand still need a call.
  const handNote = (event.cancelledAt ? attendees : live).some((row) => row.contact) ? <p className="max-w-prose text-base font-medium">{words.tellThem}</p> : null;
  const iso = event.startsAt.toISOString();
  const amount = (santim: number) => (santim > 0 ? formatEtb(santim, locale) : null);
  const canAddBooking = canChangeBookings && byHand.canAdd;
  const canShare = event.organizationId !== null && isAhead && isPublicOpen && event.visibility !== "private";
  const seriesWords = SERIES_COPY[locale];
  const more = [canDuplicate ? copy.more.duplicate : null, series ? copy.more.allDates : null, editable ? copy.more.cancel : null].filter((word) => word !== null);

  return (
    <>
      <header className="grid gap-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
        <div className="grid gap-1">
          <BackLink href={paths.back(eventId)}>{backLabel ?? copy.back}</BackLink>
          <h1 className="font-title text-4xl break-words md:text-5xl">{event.title}</h1>
          <p className="text-lg font-semibold tabular-nums">
            {formatShortDate(iso, locale)}, {formatTimeRange(iso, event.durationMinutes, locale)}
          </p>
          <p className="text-base break-words text-muted">{[space?.name ?? event.venue, formatEtb(event.priceSantim, locale), series ? describePattern(series, locale) : null, event.organizationId && isPublicOpen ? EVENT_FORM_COPY[locale].visibility.options[event.visibility].label : null].filter(Boolean).join(" · ")}</p>
        </div>
        {canAddBooking ? (
          <ActionDock>
            <Link href={partnerAddBookingPath(eventId)} className={actionClassName("primary")}>
              {words.add}
            </Link>
          </ActionDock>
        ) : null}
        {event.cancelledAt ? (
          <div className="grid gap-2 md:col-span-2">
            <p role="status" className="rounded-lg bg-clay/10 px-4 py-3 text-lg font-medium">
              {copy.cancelledNotice}
            </p>
            {handNote}
          </div>
        ) : null}
        {series && editable && !followed ? <p className="max-w-prose text-base font-medium md:col-span-2">{seriesWords.event.leftOver}</p> : null}
      </header>

      <BookedCard
        spots={spotsTaken}
        capacity={event.capacity}
        arrived={live.reduce((sum, row) => sum + (row.checkedInAt ? row.spots : 0), 0)}
        locale={locale}
        actions={
          event.cancelledAt ? null : (
            <>
              {/* Partners never see the public page, so this is where they get its link (MED-19). There is none for a private event, or while the public side is off. */}
              {canShare ? <ShareButton url={appUrl(eventPath(eventId))} title={event.title} /> : null}
              <Link href={paths.checkIn(eventId)} className={actionClassName("quiet")}>
                {copy.checkIn}
              </Link>
            </>
          )
        }
      />

      {attendees.length > 0 ? (
        <section aria-labelledby="attendees-title" className="grid gap-3">
          <h2 id="attendees-title" className="text-lg font-semibold">
            {copy.attendeesTitle}
          </h2>
          <AttendeeList
            attendees={attendees}
            now={now}
            locale={locale}
            leftSantim={leftSantim}
            renderControls={
              byHand
                ? (row) => {
                    const isPaying = row.direct.length > 0 || dueSantim(row) > 0;
                    const canChange = canChangeBookings && row.contact && isLiveBooking(row, now);
                    if (!isPaying && !canChange && !history.has(row.bookingId)) return null;
                    return (
                      <>
                        {isPaying ? (
                          <DirectPayments
                            bookingId={row.bookingId}
                            name={row.name ?? copy.unknownName}
                            dueSantim={dueSantim(row)}
                            payments={row.direct}
                            markAction={markPaidAction.bind(null, eventId, row.bookingId)}
                            undoAction={undoPaidAction.bind(null, eventId)}
                          />
                        ) : null}
                        {canChange ? (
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
                            <summary aria-label={BOOKING_HISTORY_COPY[locale].historyOf(row.name ?? copy.unknownName)} className="min-h-11 w-fit cursor-pointer content-center text-base font-semibold">
                              {BOOKING_HISTORY_COPY[locale].title}
                            </summary>
                            <div className="py-2">
                              <BookingHistory entries={history.get(row.bookingId) ?? []} locale={locale} />
                            </div>
                          </details>
                        ) : null}
                      </>
                    );
                  }
                : undefined
            }
          />
        </section>
      ) : null}

      <div className="border-t border-rule">
        {showsMoney && (event.payment === "direct" || receivedSantim > 0 || toPaySantim > 0) ? (
          <MenuSection id="direct-title" title={directWords.totals.title} state={directWords.totals.state(amount(receivedSantim), amount(toPaySantim))}>
            <MoneyTotals
              rows={[
                [directWords.totals.received, amount(receivedSantim) ?? directWords.totals.none],
                [directWords.totals.toPay, amount(toPaySantim) ?? directWords.totals.none],
              ]}
            />
            <p className="max-w-prose text-base text-muted">{directWords.totals.note}</p>
          </MenuSection>
        ) : null}

        {/* Kept apart from the totals, which only some of the team see. */}
        {byHand && paymentsWithoutBooking.length > 0 ? (
          <MenuSection id="deleted-title" title={directWords.deletedAccounts} state={showsMoney ? formatEtb(sumPayments(paymentsWithoutBooking), locale) : undefined}>
            <ul className="divide-y divide-rule">
              {paymentsWithoutBooking.map((payment) => (
                <li key={payment.id} className="py-3">
                  <PaidDirectly name={directWords.deletedAccount} note={directWords.gaveBack} paid={payment} undoAction={undoPaidAction.bind(null, eventId)} />
                </li>
              ))}
            </ul>
          </MenuSection>
        ) : null}

        {showsMoney && (onlinePriceSantim(event) > 0 || money.earnings.paidSantim > 0 || money.earnings.refundsSantim > 0 || money.earnings.refundedSantim > 0) ? (
          <MenuSection id="earnings-title" title={copy.earnings.title} state={copy.earnings.state(formatEtb(money.earnings.hostSantim, locale))}>
            {/* The fee is what was recorded at each checkout, so it carries no rate: the rate may have changed since. */}
            <MoneyTotals
              rows={[
                [copy.earnings.paid, formatEtb(money.earnings.paidSantim, locale)],
                [copy.earnings.fee, formatEtb(money.earnings.feeSantim, locale)],
                [copy.earnings.yours, formatEtb(money.earnings.hostSantim, locale)],
                [copy.earnings.refunds, formatEtb(money.earnings.refundsSantim, locale)],
                ...(money.earnings.refundedSantim > 0 ? [[copy.earnings.refunded, formatEtb(money.earnings.refundedSantim, locale)] as const] : []),
              ]}
            />
            {money.payout ? <p className="max-w-prose text-base">{copy.earnings.payout(money.payout, formatEtb(money.earnings.owedByMedaSantim, locale), locale)}</p> : null}
            {money.hasPayoutAccount ? null : (
              <FeatureGate feature="chapa_payments"><div className="grid gap-2">
                <p className="max-w-prose text-base text-muted">{copy.earnings.noAccount}</p>
                <Link href={paths.payouts} className={LONE_LINK}>
                  {copy.earnings.addAccount}
                </Link>
              </div></FeatureGate>
            )}
          </MenuSection>
        ) : null}

        {notes}

        {editable && hasReachableGuests ? (
          <MenuSection id="message-title" title={copy.messageTitle} state={copy.messageState}>
            {handNote}
            <MessageGuestsForm action={messageGuestsAction.bind(null, eventId)} max={HOST_MESSAGE_MAX} />
          </MenuSection>
        ) : null}

        {event.cancelledAt || !canChangeEvent ? null : (
          <MenuSection id="pictures-title" title={PICTURES_COPY[locale].title} state={PICTURES_COPY[locale].count(pictures.length)}>
            <GalleryEditor
              pictures={pictures}
              enabled={picturesEnabled()}
              hint={PICTURES_COPY[locale].eventHint}
              uploadAction={uploadPictureAction.bind(null, owner)}
              removeAction={removePictureAction.bind(null, owner)}
              coverAction={makeCoverAction.bind(null, owner)}
            />
          </MenuSection>
        )}

        {editable ? (
          <MenuSection id="edit-title" title={copy.editTitle} state={followed ? seriesWords.event.editState : copy.editState}>
            <p className="text-base text-muted">{copy.editNote}</p>
            {handNote}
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
          </MenuSection>
        ) : null}

        {more.length > 0 ? (
          <MenuSection id="more-title" title={copy.more.title} state={more.join(" · ")}>
            {canDuplicate ? (
              <Link href={copyEventPath(eventId)} className={LONE_LINK}>
                {copy.more.duplicate}
              </Link>
            ) : null}
            {series ? (
              <Link href={partnerSeriesPath(series.id)} className={LONE_LINK}>
                {seriesWords.event.seeAll}
              </Link>
            ) : null}
            {editable ? (
              <section aria-labelledby="cancel-title" className="grid gap-3 not-first:mt-2 not-first:border-t not-first:border-rule not-first:pt-6">
                <h3 id="cancel-title" className="text-lg font-semibold">
                  {copy.cancelTitle}
                </h3>
                <p className="max-w-prose text-base text-muted">{event.payment === "direct" ? directWords.cancelBody : copy.cancelBody}</p>
                {receivedSantim > 0 ? <p className="max-w-prose text-base font-medium">{directWords.cancelGiveBack}</p> : null}
                {handNote}
                <CancelEventForm action={cancelEventAction.bind(null, eventId)} inSeries={followed !== null} />
              </section>
            ) : null}
          </MenuSection>
        ) : null}
      </div>
    </>
  );
}
