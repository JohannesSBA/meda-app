import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookingPanel } from "@/app/(app)/events/[eventId]/_components/booking-panel";
import { EventAction } from "@/app/(app)/events/[eventId]/_components/event-action";
import { HostCard } from "@/app/(app)/events/[eventId]/_components/host-card";
import { ReportEventForm } from "@/app/(app)/events/[eventId]/_components/report-event-form";
import { GalleryView } from "@/app/(app)/_components/gallery-view";
import { getSignedInUser } from "@/lib/auth/server";
import { isLiveBooking } from "@/lib/bookings/rules";
import { loadMyBooking } from "@/lib/bookings/service";
import { EVENT_PAGE_COPY } from "@/lib/event-page-copy";
import { kindName } from "@/lib/events/categories";
import { getLocale } from "@/lib/i18n/server";
import { eventViewerRole, hasFinished, hasStarted, spotsLeft } from "@/lib/events/rules";
import { loadCanOpenEvent, loadEventDetails, loadHostCard, loadHostMessages, loadOtherDates } from "@/lib/events/service";
import { loadIsGroupMember } from "@/lib/groups/service";
import { canUsePublicSide } from "@/lib/public-side";
import { loadHasReported } from "@/lib/reports/service";
import { ADDIS_ABABA_ZONE_LABEL, formatShortDate, formatTime, formatTimeRange } from "@/lib/format";
import { SERIES_COPY } from "@/lib/series-copy";
import { eventPath, groupPath, personPath } from "@/lib/routes";
import { directionsUrl, PLACE_MAP_SIZE, placeMap } from "@/lib/maps/links";
import { geoapifyApiKey, TILE_REFERRER_POLICY } from "@/lib/maps/tiles";
import { PICTURES_COPY } from "@/lib/pictures-copy";
import { loadPictures } from "@/lib/pictures/service";

const LINK =
  "rounded-sm font-semibold text-clay underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

/** Reads the event and the session; 404 for an unknown or malformed id. */
export async function EventDetails({ params }: { params: PageProps<"/events/[eventId]">["params"] }) {
  const { eventId } = await params;
  const [details, user, locale] = await Promise.all([loadEventDetails(eventId), getSignedInUser(), getLocale()]);
  if (!details) notFound();
  const copy = EVENT_PAGE_COPY[locale];

  const { event, spotsTaken, groupName, groupVerified } = details;
  const now = new Date();
  const iso = event.startsAt.toISOString();
  const left = spotsLeft(event.capacity, spotsTaken);
  // Geoapify's key is restricted to Meda's domains, so the picture sends the site's origin (TILE_REFERRER_POLICY).
  const map = placeMap(event.latitude, event.longitude, geoapifyApiKey());
  const role = eventViewerRole(event, user?.id ?? null);
  const saved = user && role === "guest" ? await loadMyBooking(event.id, user.id) : null;
  const booking = saved && isLiveBooking(saved, now) ? saved : null;
  // A banned host's events are hidden (issue #80), except from guests who already hold spots:
  // they keep this page so they can still cancel, and be refunded, before it starts.
  if (details.hostBanned && !booking) notFound();
  if (!(await loadCanOpenEvent(event, user?.id ?? null))) notFound();
  const isPrivate = event.visibility === "private";
  const started = hasStarted(event, now);
  // The host's notes are for the people coming (issue #60), not for anyone browsing.
  // Signed-in people other than the host can report a live event (issue #85).
  const canReport = user !== null && role !== "host" && event.cancelledAt === null && (!isPrivate || booking !== null);
  const canBrowse = await canUsePublicSide();
  const [messages, pictures, host, inGroup, reported, otherDates] = await Promise.all([
    role === "host" || booking ? loadHostMessages(event.id) : Promise.resolve([]),
    loadPictures({ kind: "event", id: event.id }),
    event.organizerId ? loadHostCard(event.organizerId, event.organizationId) : Promise.resolve(null),
    // A group's page is for its members only, so the host card links only them to it.
    event.groupId && user ? loadIsGroupMember({ groupId: event.groupId, userId: user.id }) : Promise.resolve(false),
    canReport ? loadHasReported({ eventId: event.id, userId: user.id }) : Promise.resolve(false),
    event.seriesId && canBrowse ? loadOtherDates({ eventId: event.id, seriesId: event.seriesId, now }) : Promise.resolve([]),
  ]);
  const group =
    event.groupId && groupName
      ? { name: groupName, verified: groupVerified, membersOnly: event.membersOnly, href: inGroup ? groupPath(event.groupId) : null }
      : null;
  const state = { role, eventId: event.id, isCancelled: event.cancelledAt !== null, isFinished: hasFinished(event, now), hasStarted: started, spotsLeft: left, hasBooking: booking !== null, inReview: event.reviewHeldAt !== null, isPrivate };

  return (
    <article className="grid gap-8 md:grid-cols-[minmax(0,1fr)_22rem] md:gap-12">
      <div className="grid content-start gap-6">
        <GalleryView pictures={pictures} title={event.title} copy={PICTURES_COPY[locale]} />
        <div className="grid gap-2">
          <p className="text-base font-medium text-muted">{kindName(event.kind, locale)}</p>
          <h1 className="font-title text-4xl break-words md:text-6xl">{event.title}</h1>
        </div>

        <dl className="grid gap-x-8 gap-y-4 border-y border-rule py-5 text-lg sm:grid-cols-2">
          <div>
            <dt className="text-base text-muted">{copy.when}</dt>
            <dd className="font-medium">
              <time dateTime={iso}>
                {formatShortDate(iso, locale)}, {formatTimeRange(iso, event.durationMinutes, locale)} {ADDIS_ABABA_ZONE_LABEL}
              </time>
              <span className="block text-base font-normal text-muted">{copy.minutes(event.durationMinutes)}</span>
            </dd>
          </div>
          <div>
            <dt className="text-base text-muted">{copy.where}</dt>
            <dd className="font-medium">
              {event.venue}
              <span className="block text-base font-normal text-muted">{event.area}</span>
            </dd>
          </div>
          <div>
            <dt className="text-base text-muted">{copy.price}</dt>
            <dd className="font-medium tabular-nums">{copy.pricePerSpot(event.priceSantim)}</dd>
          </div>
          <div>
            <dt className="text-base text-muted">{copy.spots}</dt>
            <dd className="font-medium tabular-nums">{copy.spotsLeft(left, event.capacity)}</dd>
          </div>
        </dl>

        <div className="grid gap-3">
          <EventAction
            state={state}
            locale={locale}
            booking={<BookingPanel eventId={event.id} priceSantim={event.priceSantim} payment={event.payment} spotsLeft={left} booking={booking} locked={started} hostBanned={details.hostBanned === true} salesPaused={event.salesPausedAt !== null} inReview={event.reviewHeldAt !== null} partnerPaused={details.partnerPaused} locale={locale} />}
          />
        </div>

        {otherDates.length > 0 ? (
          <section aria-labelledby="other-dates" className="grid gap-1">
            <h2 id="other-dates" className="text-xl font-semibold">
              {SERIES_COPY[locale].otherDates}
            </h2>
            <ul className="grid gap-x-8 sm:grid-cols-2">
              {otherDates.map(({ id, startsAt, durationMinutes }) => (
                <li key={id}>
                  <Link href={eventPath(id)} className={`${LINK} inline-flex min-h-11 items-center text-lg tabular-nums`}>
                    {formatShortDate(startsAt.toISOString(), locale)}, {formatTimeRange(startsAt.toISOString(), durationMinutes, locale)}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <HostCard host={host} group={group} profileHref={canBrowse && host?.hasPublicProfile && event.organizerId ? personPath(event.organizerId) : null} locale={locale} />
        {canReport ? <ReportEventForm eventId={event.id} alreadyReported={reported} /> : null}

        {messages.length > 0 ? (
          <section aria-labelledby="host-messages" className="grid gap-3">
            <h2 id="host-messages" className="text-xl font-semibold">
              {copy.hostMessages}
            </h2>
            <ol className="grid divide-y divide-rule border-y border-rule">
              {messages.map((message) => {
                const sent = message.createdAt.toISOString();
                return (
                  <li key={message.id} className="grid gap-1 py-4">
                    <p className="text-lg break-words whitespace-pre-line">{message.body}</p>
                    <time dateTime={sent} className="text-base text-muted">
                      {formatShortDate(sent, locale)}, {formatTime(sent, locale)}
                    </time>
                  </li>
                );
              })}
            </ol>
          </section>
        ) : null}
      </div>

      <figure className="grid content-start gap-2">
        {map.kind === "image" ? (
          <>
            {/* Geoapify already sizes it for the screen, so Next's image optimizer has nothing to add. */}
            <Image
              src={map.src}
              alt={copy.mapTitle(event.venue)}
              width={PLACE_MAP_SIZE.width}
              height={PLACE_MAP_SIZE.height}
              unoptimized
              referrerPolicy={TILE_REFERRER_POLICY}
              className="aspect-[4/3] w-full rounded-lg border border-rule bg-rule/40 object-cover"
            />
            <span className="text-xs text-muted">{map.credit}</span>
          </>
        ) : (
          <iframe
            title={copy.mapTitle(event.venue)}
            src={map.src}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="aspect-[4/3] w-full rounded-lg border border-rule bg-rule/40"
          />
        )}
        <figcaption>
          <a href={directionsUrl(event.latitude, event.longitude)} target="_blank" rel="noopener noreferrer" className={LINK}>
            {copy.directions}
          </a>
        </figcaption>
      </figure>
    </article>
  );
}
