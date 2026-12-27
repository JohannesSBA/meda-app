import Link from "next/link";
import { FirstThingBlock } from "@/app/(partner)/partner/_components/first-thing-block";
import { EmptyList, listHref, ViewLinks } from "@/app/(partner)/partner/_components/lists";
import { TEXT_LINK } from "@/app/auth/_components/field-styles";
import { actionClassName } from "@/components/ui/action-styles";
import { Pager } from "@/components/ui/pager";
import { bookingStatus } from "@/lib/bookings/rules";
import { formatShortDate, formatTime } from "@/lib/format";
import { getLocale } from "@/lib/i18n/server";
import { MANAGE_COPY } from "@/lib/manage-copy";
import { parseView } from "@/lib/organizations/event-filter";
import { loadFirstThing } from "@/lib/organizations/first-thing-service";
import { loadSpacesInUse, loadWorkspaceBookings, requireWorkspace } from "@/lib/organizations/workspace";
import { parsePage } from "@/lib/pagination";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { PITCH_BOOKING_COPY, slotName } from "@/lib/pitch-booking-copy";
import { PARTNER_ROUTES, partnerEventPath } from "@/lib/routes";

/** Bookings across all the partner's events. */
export async function BookingsList({ searchParams }: { searchParams: PageProps<"/partner/bookings">["searchParams"] }) {
  const [params, workspace, locale] = await Promise.all([searchParams, requireWorkspace("takeBookings"), getLocale()]);
  const copy = PARTNER_WORKSPACE_COPY[locale];
  const manage = MANAGE_COPY[locale];
  const path = PARTNER_ROUTES.bookings;
  const view = parseView(params.view);
  const now = new Date();
  const { organizationId } = workspace;
  const [bookings, spaces] = await Promise.all([loadWorkspaceBookings({ organizationId, view, page: parsePage(params.page), now }), loadSpacesInUse(organizationId)]);
  const first = bookings.items.length === 0 ? await loadFirstThing(workspace, "bookings") : null;
  if (first) return <FirstThingBlock first={first} locale={locale} />;
  const canBook = !workspace.pausedAt && spaces.length > 0;

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ViewLinks current={view} hrefFor={(other) => listHref(path, { view: other })} locale={locale} />
        {canBook ? (
          <Link href={PARTNER_ROUTES.newBooking} className={actionClassName("primary")}>
            {PITCH_BOOKING_COPY[locale].book}
          </Link>
        ) : null}
      </div>
      {bookings.items.length === 0 ? (
        <EmptyList page={bookings.page} firstPage={listHref(path, { view })} empty={copy.bookings.empty[view]} locale={locale} />
      ) : (
        <>
          <ul className="divide-y divide-rule border-y border-rule">
            {bookings.items.map((booking) => {
              const iso = booking.event.startsAt.toISOString();
              const status = bookingStatus(booking, now);
              return (
                <li key={booking.id} className={`grid gap-x-6 gap-y-1 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_auto] md:px-2 ${status === "cancelled" ? "text-muted" : ""}`}>
                  <p className="text-lg font-semibold break-words">
                    {booking.guestName ?? manage.unknownName}
                    {booking.event.isRental ? null : <span className="block text-base font-normal text-muted tabular-nums">{copy.spots(booking.spots)}</span>}
                  </p>
                  <p className="min-w-0 text-base break-words">
                    <Link href={partnerEventPath(booking.event.id)} className={TEXT_LINK}>
                      {slotName(booking.event, locale)}
                      {booking.event.isRental ? `, ${booking.event.spaceName}` : null}
                    </Link>
                    <time dateTime={iso} className="block text-muted">
                      {formatShortDate(iso, locale)}, {formatTime(iso, locale)}
                    </time>
                  </p>
                  <p className="text-base font-medium sm:text-right">
                    {booking.checkedInAt ? manage.checkedIn : manage.status[status]}
                    {booking.paid ? <span className="block text-pitch">{manage.paid}</span> : null}
                  </p>
                </li>
              );
            })}
          </ul>
          <Pager page={bookings} hrefFor={(page) => listHref(path, { view, page })} locale={locale} />
        </>
      )}
    </div>
  );
}
