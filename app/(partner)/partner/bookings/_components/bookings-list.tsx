import Link from "next/link";
import { DayGroups } from "@/app/(partner)/partner/_components/day-groups";
import { FirstThingBlock } from "@/app/(partner)/partner/_components/first-thing-block";
import { EmptyList, listHref, PeriodLinks } from "@/app/(partner)/partner/_components/lists";
import { ActionDock } from "@/components/ui/action-dock";
import { actionClassName } from "@/components/ui/action-styles";
import { ListRow } from "@/components/ui/list-row";
import { Pager } from "@/components/ui/pager";
import { bookingStatus } from "@/lib/bookings/rules";
import { formatTime } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";
import { getLocale } from "@/lib/i18n/server";
import { MANAGE_COPY } from "@/lib/manage-copy";
import { parseView } from "@/lib/organizations/event-filter";
import { loadFirstThing } from "@/lib/organizations/first-thing-service";
import { loadSpacesInUse, loadWorkspaceBookings, requireWorkspace } from "@/lib/organizations/workspace";
import type { WorkspaceBooking } from "@/lib/organizations/workspace-queries";
import { parsePage } from "@/lib/pagination";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { PITCH_BOOKING_COPY, slotName } from "@/lib/pitch-booking-copy";
import { PARTNER_ROUTES, partnerEventPath } from "@/lib/routes";
import { addisAbabaDate } from "@/lib/time";

function BookingItem({ booking, now, locale }: { booking: WorkspaceBooking; now: Date; locale: Locale }) {
  const { event } = booking;
  const manage = MANAGE_COPY[locale];
  const status = bookingStatus(booking, now);
  const isOff = status === "cancelled";
  const isPaid = booking.paid ? <span className="block text-good">{manage.paid}</span> : null;
  const stand = booking.checkedInAt ? manage.checkedIn : manage.status[status];
  return (
    <ListRow
      lead={formatTime(event.startsAt.toISOString(), locale)}
      title={<span className={isOff ? "text-muted" : undefined}>{booking.guestName ?? manage.unknownName}</span>}
      href={partnerEventPath(event.id)}
      detail={event.isRental ? `${slotName(event, locale)}, ${event.spaceName}` : `${slotName(event, locale)} · ${PARTNER_WORKSPACE_COPY[locale].spots(booking.spots)}`}
      value={
        // Paid says it's confirmed too.
        isPaid && status === "confirmed" && !booking.checkedInAt ? (
          isPaid
        ) : (
          <>
            <span className={isOff ? "font-normal text-muted" : "font-normal"}>{stand}</span>
            {isPaid}
          </>
        )
      }
    />
  );
}

/** Bookings across all the partner's events. */
export async function BookingsList({ searchParams }: { searchParams: PageProps<"/partner/bookings">["searchParams"] }) {
  const [params, workspace, locale] = await Promise.all([searchParams, requireWorkspace("takeBookings"), getLocale()]);
  const copy = PARTNER_WORKSPACE_COPY[locale];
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
        <PeriodLinks current={view} hrefFor={(other) => listHref(path, { view: other })} locale={locale} />
        {canBook ? (
          <ActionDock>
            <Link href={PARTNER_ROUTES.newBooking} className={actionClassName("primary")}>
              {PITCH_BOOKING_COPY[locale].book}
            </Link>
          </ActionDock>
        ) : null}
      </div>
      {bookings.items.length === 0 ? (
        <EmptyList page={bookings.page} firstPage={listHref(path, { view })} empty={copy.bookings.empty[view]} locale={locale} />
      ) : (
        <>
          <DayGroups items={bookings.items} dayOf={({ event }) => addisAbabaDate(event.startsAt)} row={(booking) => <BookingItem booking={booking} now={now} locale={locale} />} now={now} locale={locale} />
          <Pager page={bookings} hrefFor={(page) => listHref(path, { view, page })} locale={locale} />
        </>
      )}
    </div>
  );
}
