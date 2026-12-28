import Link from "next/link";
import { FirstThingBlock } from "@/app/(partner)/partner/_components/first-thing-block";
import { EmptyList, listHref } from "@/app/(partner)/partner/_components/lists";
import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";
import { LONE_LINK } from "@/components/ui/link-styles";
import { ListRow } from "@/components/ui/list-row";
import { Pager } from "@/components/ui/pager";
import { MAX_SEARCH_LENGTH, parseSearchQuery } from "@/lib/events/search";
import { formatDay } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";
import { getLocale } from "@/lib/i18n/server";
import { MANAGE_COPY } from "@/lib/manage-copy";
import { loadFirstThing } from "@/lib/organizations/first-thing-service";
import type { WorkspaceGuest } from "@/lib/organizations/guest-queries";
import { loadWorkspaceGuests, requireWorkspace } from "@/lib/organizations/workspace";
import { parsePage } from "@/lib/pagination";
import { PARTNER_GUESTS_COPY } from "@/lib/partner-guests-copy";
import { formatPhone } from "@/lib/people/phone";
import { PARTNER_ROUTES, partnerGuestPath } from "@/lib/routes";
import { addisAbabaDate } from "@/lib/time";

/** A plain GET form, so search works before JavaScript loads. */
function GuestSearch({ query, locale }: { query: string; locale: Locale }) {
  const copy = PARTNER_GUESTS_COPY[locale];
  return (
    <form role="search" action={PARTNER_ROUTES.guests} className="flex max-w-xl flex-wrap items-end gap-3">
      <label className={`grid min-w-0 flex-1 basis-56 gap-2 ${LABEL}`}>
        {copy.search}
        <input type="search" name="q" defaultValue={query} maxLength={MAX_SEARCH_LENGTH} enterKeyHint="search" className={`${FIELD} font-normal`} />
      </label>
      <ActionButton type="submit" variant="quiet">
        {copy.searchSubmit}
      </ActionButton>
    </form>
  );
}

function GuestRow({ guest, locale }: { guest: WorkspaceGuest; locale: Locale }) {
  const copy = PARTNER_GUESTS_COPY[locale];
  const lastEvent = copy.lastEvent(formatDay(addisAbabaDate(guest.lastEventAt), locale));
  return (
    <ListRow
      title={guest.name ?? (guest.contactId ? copy.erased : MANAGE_COPY[locale].unknownName)}
      href={partnerGuestPath(guest.id)}
      detail={guest.phone ? `${formatPhone(guest.phone)} · ${lastEvent}` : lastEvent}
      value={
        <>
          {copy.bookings(guest.events)}
          {guest.noShows > 0 ? <span className="block font-normal text-muted">{copy.noShows(guest.noShows)}</span> : null}
        </>
      }
    />
  );
}

/** Everyone who has booked with the partner, by name, or those a search matches. */
export async function GuestsList({ searchParams }: { searchParams: PageProps<"/partner/guests">["searchParams"] }) {
  const [params, workspace, locale] = await Promise.all([searchParams, requireWorkspace("takeBookings"), getLocale()]);
  const copy = PARTNER_GUESTS_COPY[locale];
  const query = parseSearchQuery(params.q);
  const guests = await loadWorkspaceGuests({ organizationId: workspace.organizationId, query, page: parsePage(params.page), now: new Date() });
  const hrefFor = (page: number) => listHref(PARTNER_ROUTES.guests, { q: query, page });
  const isEmpty = guests.items.length === 0;
  const first = isEmpty ? await loadFirstThing(workspace, "guests") : null;
  if (first) return <FirstThingBlock first={first} locale={locale} />;

  return (
    <div className="grid gap-5">
      {isEmpty && !query && guests.page === 1 ? null : <GuestSearch query={query} locale={locale} />}
      {isEmpty ? (
        <EmptyList page={guests.page} firstPage={hrefFor(1)} empty={query ? { title: copy.noMatch(query), body: copy.noMatchBody } : copy.empty} locale={locale} />
      ) : (
        <>
          <ul className="border-t border-rule">
            {guests.items.map((guest) => (
              <GuestRow key={guest.id} guest={guest} locale={locale} />
            ))}
          </ul>
          <Pager page={guests} hrefFor={hrefFor} locale={locale} />
        </>
      )}
      {query ? (
        <Link href={PARTNER_ROUTES.guests} className={LONE_LINK}>
          {copy.clearSearch}
        </Link>
      ) : null}
    </div>
  );
}
