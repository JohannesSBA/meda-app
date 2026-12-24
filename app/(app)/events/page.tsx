import type { Metadata } from "next";
import { Suspense } from "react";
import { EventGridPlaceholder } from "@/app/(app)/_components/event-grid-placeholder";
import { EventMap } from "@/app/(app)/events/_components/event-map";
import { EventSearchResults } from "@/app/(app)/events/_components/event-search-results";
import { EventFiltersForm } from "@/app/(app)/events/_components/event-filters-form";
import { ViewToggle } from "@/app/(app)/events/_components/view-toggle";
import { EVENT_SEARCH_COPY } from "@/lib/event-search-copy";
import { getLocale } from "@/lib/i18n/server";
import { sendPartnersToWorkspace } from "@/lib/organizations/workspace";
import { requirePublicSide } from "@/lib/public-side";
import { mapTiles } from "@/lib/maps/tiles";
import { parseEventView, EVENT_SEARCH_PARAM, EVENT_VIEW_PARAM } from "@/lib/routes";
import { AFTER_PARAM, parseEventCursor } from "@/lib/events/cursor";
import { eventFilterParams, parseEventFilters } from "@/lib/events/filters";
import { parseSearchQuery } from "@/lib/events/search";

export async function generateMetadata(): Promise<Metadata> {
  return { title: EVENT_SEARCH_COPY[await getLocale()].metaTitle };
}

/** Picks the cards or the map from the URL. */
async function EventsView({ searchParams }: { searchParams: PageProps<"/events">["searchParams"] }) {
  await sendPartnersToWorkspace();
  await requirePublicSide();
  const [params, locale] = await Promise.all([searchParams, getLocale()]);
  const view = parseEventView(params[EVENT_VIEW_PARAM]);
  const query = parseSearchQuery(params[EVENT_SEARCH_PARAM]);
  const filters = parseEventFilters((name) => params[name]);
  const filterQuery = new URLSearchParams(eventFilterParams(filters)).toString();
  return (
    <>
      <ViewToggle current={view} query={query} filters={filters} locale={locale} />
      {/* Keyed by what's applied: the controls keep what was picked otherwise, after client-side navigation (Clear filters, a shared link) changed the URL under them. */}
      <EventFiltersForm key={filterQuery || "none"} filters={filters} query={query} view={view} locale={locale} />
      {view === "map" ? (
        <EventMap tiles={mapTiles()} filterQuery={filterQuery} />
      ) : (
        <EventSearchResults query={query} filters={filters} after={parseEventCursor(params[AFTER_PARAM])} />
      )}
    </>
  );
}

/**
 * Browsing events: the header search's results, as cards that keep loading as you scroll,
 * soonest first, or the same upcoming events on a map (`?view=map`, issue #28), both narrowed by the filters (issue #63).
 */
export default async function EventSearchPage({ searchParams }: PageProps<"/events">) {
  const copy = EVENT_SEARCH_COPY[await getLocale()];
  return (
    <main className="mx-auto grid w-full max-w-7xl flex-1 content-start gap-6 px-4 py-8 md:px-8 md:py-12">
      <Suspense fallback={<EventGridPlaceholder label={copy.loading} />}>
        <EventsView searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
