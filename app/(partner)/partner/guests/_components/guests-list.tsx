import { EmptyList, listHref } from "@/app/(partner)/partner/_components/lists";
import { Pager } from "@/components/ui/pager";
import { formatShortDate } from "@/lib/format";
import { getLocale } from "@/lib/i18n/server";
import { MANAGE_COPY } from "@/lib/manage-copy";
import { loadWorkspaceGuests, requireWorkspace } from "@/lib/organizations/workspace";
import { parsePage } from "@/lib/pagination";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { PARTNER_ROUTES } from "@/lib/routes";

/** Everyone who has booked with the partner, by name. */
export async function GuestsList({ searchParams }: { searchParams: PageProps<"/partner/guests">["searchParams"] }) {
  const [params, workspace, locale] = await Promise.all([searchParams, requireWorkspace(), getLocale()]);
  const copy = PARTNER_WORKSPACE_COPY[locale];
  const guests = await loadWorkspaceGuests({ organizationId: workspace.organizationId, page: parsePage(params.page), now: new Date() });
  const hrefFor = (page: number) => listHref(PARTNER_ROUTES.guests, { page });

  if (guests.items.length === 0) return <EmptyList page={guests.page} firstPage={hrefFor(1)} empty={copy.guests.empty} locale={locale} />;
  return (
    <div className="grid gap-5">
      <ul className="divide-y divide-rule border-y border-rule">
        {guests.items.map((guest) => (
          <li key={guest.userId} className="grid gap-x-6 gap-y-1 py-4 text-base sm:grid-cols-[minmax(0,1fr)_12rem_12rem] md:px-2">
            <p className="text-lg font-semibold break-words">
              {guest.name ?? MANAGE_COPY[locale].unknownName}
              <span className="block text-base font-normal text-muted">{copy.guests.lastEvent(formatShortDate(guest.lastEventAt.toISOString(), locale))}</span>
            </p>
            <p className="tabular-nums">
              {copy.guests.bookings(guest.events)}
              <span className="block text-muted">{copy.spots(guest.spots)}</span>
            </p>
            <p className="text-muted">{copy.guests.arrived(guest.arrived)}</p>
          </li>
        ))}
      </ul>
      <Pager page={guests} hrefFor={hrefFor} locale={locale} />
    </div>
  );
}
