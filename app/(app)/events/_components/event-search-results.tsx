import Link from "next/link";
import { EventGrid } from "@/app/(app)/_components/event-grid";
import { CompassIcon } from "@/app/(app)/_components/icons";
import { setCityAction } from "@/app/(app)/events/actions";
import { actionClassName } from "@/components/ui/action-styles";
import { ActionButton } from "@/components/ui/action-button";
import { EmptyState } from "@/components/ui/empty-state";
import { LONE_LINK } from "@/components/ui/link-styles";
import { DASHBOARD_COPY } from "@/lib/dashboard-copy";
import { EVENT_SEARCH_COPY } from "@/lib/event-search-copy";
import { loadSearchCards } from "@/lib/events/browse";
import { cityOf } from "@/lib/events/cities";
import type { EventCursor } from "@/lib/events/cursor";
import { hasFilters, NO_FILTERS, type EventFilters } from "@/lib/events/filters";
import { eventSearchHref, eventSearchParams } from "@/lib/events/links";
import { getLocale } from "@/lib/i18n/server";
import { EVENT_SEARCH_API, SIGNED_IN_ROUTES } from "@/lib/routes";

/** Searches on the server, narrowed by the filters, and shows the first cards; the grid loads the rest. */
export async function EventSearchResults({ query, filters, after }: { query: string; filters: EventFilters; after: EventCursor | null }) {
  const locale = await getLocale();
  const copy = EVENT_SEARCH_COPY[locale];
  const search = { query, filters };
  const first = await loadSearchCards({ ...search, after });
  const pageHref = eventSearchHref(search);
  // Only someone who followed the link before JavaScript loaded, or a copy of it, starts partway through the list.
  const fromStart = after ? (
    <Link href={pageHref} className={LONE_LINK}>
      {copy.pastEnd.fromStart}
    </Link>
  ) : null;

  if (first.events.length > 0) {
    return (
      <>
        {fromStart}
        <EventGrid first={first} source={eventSearchHref(search, EVENT_SEARCH_API)} pageHref={pageHref} />
      </>
    );
  }
  if (after) {
    return (
      <EmptyState Icon={CompassIcon} title={copy.pastEnd.title} body={copy.pastEnd.body}>
        {fromStart}
      </EmptyState>
    );
  }
  // The city stays picked between visits, so a search that finds nothing always offers to look further.
  const allOfEthiopia = filters.city ? (
    <form action={setCityAction}>
      <input type="hidden" name="search" value={eventSearchParams(search)} />
      <ActionButton type="submit">{copy.city.seeAll}</ActionButton>
    </form>
  ) : null;
  if (hasFilters(filters)) {
    return (
      <EmptyState Icon={CompassIcon} title={copy.filters.emptyTitle} body={copy.filters.emptyBody}>
        {allOfEthiopia}
        <Link href={eventSearchHref({ query, filters: { ...NO_FILTERS, city: filters.city } })} className={actionClassName(filters.city ? "quiet" : "primary")}>
          {copy.filters.clear}
        </Link>
      </EmptyState>
    );
  }
  if (query) {
    return (
      <EmptyState Icon={CompassIcon} title={copy.empty.title(query)} body={copy.empty.body}>
        {allOfEthiopia}
        <Link href={eventSearchHref({ query: "", filters })} className={actionClassName(filters.city ? "quiet" : "primary")}>
          {copy.empty.showAll}
        </Link>
      </EmptyState>
    );
  }
  const host = (
    <Link href={SIGNED_IN_ROUTES.newEvent} className={actionClassName(filters.city ? "quiet" : "primary")}>
      {DASHBOARD_COPY[locale].shortcuts.host}
    </Link>
  );
  if (filters.city) {
    return (
      <EmptyState Icon={CompassIcon} title={copy.city.emptyTitle(cityOf(filters.city).name[locale])} body={copy.city.emptyBody}>
        {allOfEthiopia}
        {host}
      </EmptyState>
    );
  }
  return (
    <EmptyState Icon={CompassIcon} title={copy.noEvents.title} body={copy.noEvents.body}>
      {host}
    </EmptyState>
  );
}
