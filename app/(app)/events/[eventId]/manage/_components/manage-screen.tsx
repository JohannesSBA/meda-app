import { FeatureGate } from "@/components/feature-flags/provider";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { cancelEventAction, editEventAction, messageGuestsAction } from "@/app/(app)/events/[eventId]/manage/actions";
import { AttendeeList } from "@/app/(app)/events/[eventId]/manage/_components/attendee-list";
import { CancelEventForm } from "@/app/(app)/events/[eventId]/manage/_components/cancel-event-form";
import { MessageGuestsForm } from "@/app/(app)/events/[eventId]/manage/_components/message-guests-form";
import { NewEventForm } from "@/app/(app)/events/new/_components/new-event-form";
import { makeCoverAction, removePictureAction, uploadPictureAction } from "@/app/(app)/_actions/pictures";
import { GalleryEditor } from "@/app/(app)/_components/gallery-editor";
import { CopyLink } from "@/components/ui/copy-link";
import { mapTiles } from "@/lib/maps/tiles";
import { actionClassName } from "@/components/ui/action-styles";
import { appUrl } from "@/lib/app-url";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { isLiveBooking } from "@/lib/bookings/rules";
import { HOST_MESSAGE_MAX } from "@/lib/events/emails";
import { eventFormValues } from "@/lib/events/manage-rules";
import { hasStarted } from "@/lib/events/rules";
import { loadManageView } from "@/lib/events/service";
import { getLocale } from "@/lib/i18n/server";
import { MANAGE_COPY } from "@/lib/manage-copy";
import { checkInPath, eventPath, SIGNED_IN_ROUTES } from "@/lib/routes";
import { formatEtb } from "@/lib/format";
import { loadHostEarnings } from "@/lib/payouts/service";
import { addisAbabaDate } from "@/lib/time";
import { PICTURES_COPY } from "@/lib/pictures-copy";
import type { PictureOwner } from "@/lib/pictures/rules";
import { loadPictures, picturesEnabled } from "@/lib/pictures/service";

const BACK =
  "justify-self-start rounded-sm text-base font-semibold text-clay underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

type ManagePaths = { back: (eventId: string) => string; checkIn: (eventId: string) => string; settings: string };
const HOST_PATHS: ManagePaths = { back: eventPath, checkIn: checkInPath, settings: SIGNED_IN_ROUTES.settings };

/**
 * Loads the event for whoever runs it; anyone else gets the not-found screen. The partner workspace
 * (MED-18) shows it too, with its own `paths`, its own way back, and the money only to the owner.
 */
export async function ManageScreen({
  params,
  paths = HOST_PATHS,
  backLabel,
  showsMoney = true,
}: {
  params: Promise<{ eventId: string }>;
  paths?: ManagePaths;
  backLabel?: string;
  showsMoney?: boolean;
}) {
  const { eventId } = await params;
  const user = await getSignedInUser();
  if (!user) redirect(SIGN_IN_PATH);
  const now = new Date();
  const view = await loadManageView({ eventId, hostId: user.id, now });
  if (!view) notFound();

  const { event, attendees, spotsTaken } = view;
  const owner: PictureOwner = { kind: "event", id: event.id };
  const [locale, money, pictures] = await Promise.all([getLocale(), loadHostEarnings({ event, hostId: event.organizerId ?? user.id }), loadPictures(owner)]);
  const copy = MANAGE_COPY[locale];
  const editable = !event.cancelledAt && !hasStarted(event, now);
  const hasGuests = attendees.some((row) => isLiveBooking(row, now));

  return (
    <>
      <div className="grid gap-1">
        <Link href={paths.back(eventId)} className={BACK}>
          {backLabel ?? copy.back}
        </Link>
        <h1 className="font-title text-4xl md:text-5xl">{copy.title}</h1>
        <p className="text-lg text-muted">{event.title}</p>
        {event.cancelledAt ? (
          <p role="status" className="mt-2 rounded-lg bg-clay/10 px-4 py-3 text-lg font-medium">
            {copy.cancelledNotice}
          </p>
        ) : null}
      </div>

      {/* Partners never see the public page, so this is where they get its link (MED-19). */}
      {event.organizationId && editable ? (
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
        <AttendeeList attendees={attendees} now={now} locale={locale} />
      </section>

      {showsMoney && (event.priceSantim > 0 || money.earnings.paidSantim > 0 || money.earnings.refundsSantim > 0 || money.earnings.refundedSantim > 0) ? (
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
              <Link href={`${paths.settings}#settings-payouts-title`} className={BACK}>
                {copy.earnings.addAccount}
              </Link>
            </div></FeatureGate>
          )}
        </section>
      ) : null}

      {editable && hasGuests ? (
        <section aria-labelledby="message-title" className="grid gap-3">
          <h2 id="message-title" className="text-2xl font-semibold">
            {copy.messageTitle}
          </h2>
          <MessageGuestsForm action={messageGuestsAction.bind(null, eventId)} max={HOST_MESSAGE_MAX} />
        </section>
      ) : null}

      {event.cancelledAt ? null : (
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
          </div>
          <NewEventForm
            action={editEventAction.bind(null, eventId)}
            tiles={mapTiles()}
            minDate={addisAbabaDate(now)}
            initial={eventFormValues(event)}
            submitLabels={copy.save}
            visibility={event.organizationId ? event.visibility : undefined}
          />
        </section>
      ) : null}

      {editable ? (
        <section aria-labelledby="cancel-title" className="grid gap-3 border-t border-rule pt-8">
          <h2 id="cancel-title" className="text-2xl font-semibold">
            {copy.cancelTitle}
          </h2>
          <p className="max-w-prose text-base text-muted">{copy.cancelBody}</p>
          <CancelEventForm action={cancelEventAction.bind(null, eventId)} />
        </section>
      ) : null}
    </>
  );
}
