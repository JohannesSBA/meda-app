import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { EventGridPlaceholder } from "@/app/(app)/_components/event-grid-placeholder";
import { EventMap } from "@/app/(app)/events/_components/event-map";
import { EventSearchResults } from "@/app/(app)/events/_components/event-search-results";
import { CategoryChips } from "@/app/(app)/events/_components/category-chips";
import { CityPicker } from "@/app/(app)/events/_components/city-picker";
import { EventFiltersSheet } from "@/app/(app)/events/_components/event-filters-sheet";
import { EventSearchBox } from "@/app/(app)/events/_components/event-search-box";
import { ViewToggle } from "@/app/(app)/events/_components/view-toggle";
import { EVENT_SEARCH_COPY } from "@/lib/event-search-copy";
import { getLocale } from "@/lib/i18n/server";
import { sendPartnersToWorkspace } from "@/lib/organizations/workspace";
import { requirePublicSide } from "@/lib/public-side";
import { mapTiles } from "@/lib/maps/tiles";
import { parseEventView, EVENT_SEARCH_PARAM, EVENT_VIEW_PARAM } from "@/lib/routes";
import { CITY_COOKIE, cityOf, parseCity } from "@/lib/events/cities";
import { DEFAULT_MAP_CENTER } from "@/lib/events/new-event";
import { AFTER_PARAM, parseEventCursor } from "@/lib/events/cursor";
import { eventFilterParams, parseEventFilters, type EventFilters } from "@/lib/events/filters";
import { parseSearchQuery } from "@/lib/events/search";

export async function generateMetadata(): Promise<Metadata> {
  return { title: EVENT_SEARCH_COPY[await getLocale()].metaTitle };
}

/** What to look for, and where: the title, the city, and one line of controls, so events start high on the screen. */
async function EventsView({ searchParams }: { searchParams: PageProps<"/events">["searchParams"] }) {
  await sendPartnersToWorkspace();
  await requirePublicSide();
  const [params, locale, cookieStore] = await Promise.all([searchParams, getLocale(), cookies()]);
  const copy = EVENT_SEARCH_COPY[locale];
  const view = parseEventView(params[EVENT_VIEW_PARAM]);
  // The map shows everything in view: only the list searches by words.
  const query = view === "map" ? "" : parseSearchQuery(params[EVENT_SEARCH_PARAM]);
  const asked = parseEventFilters((name) => params[name]);
  // A link's own city wins over the one the reader picked last.
  const filters: EventFilters = { ...asked, city: asked.city ?? parseCity(cookieStore.get(CITY_COOKIE)?.value) };
  const search = { query, filters, view, locale };
  // The map shows the area it's looking at, whatever the city.
  const mapFilters = new URLSearchParams(eventFilterParams({ ...filters, city: null })).toString();
  return (
    <>
      {/* Keyed by what's applied: the controls keep what was picked otherwise, and a sheet stays open, after client-side navigation (Clear filters, a new city) changed the URL under them. */}
      <div key={`${query} ${eventFilterParams(filters)}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 md:grid-cols-[minmax(0,1fr)_auto_auto]">
        <div className="grid min-w-0">
          <h1 className="font-title text-4xl break-words md:text-5xl">{query ? copy.resultsTitle(query) : copy.allTitle}</h1>
          <CityPicker {...search} />
        </div>
        <ViewToggle current={view} query={query} filters={filters} locale={locale} />
        <div className="col-span-full flex gap-2 md:col-span-1 md:col-start-2 md:row-start-1">
          <EventSearchBox query={query} filters={filters} locale={locale} />
          <EventFiltersSheet {...search} />
        </div>
        <div className="col-span-full min-w-0">
          <CategoryChips {...search} />
        </div>
      </div>
      {view === "map" ? (
        <EventMap key={filters.city ?? "all"} tiles={mapTiles()} center={filters.city ? cityOf(filters.city) : DEFAULT_MAP_CENTER} filterQuery={mapFilters} />
      ) : (
        <EventSearchResults query={query} filters={filters} after={parseEventCursor(params[AFTER_PARAM])} />
      )}
    </>
  );
}

/**
 * Browsing events, as cards that keep loading as you scroll, soonest first, or the same upcoming
 * events on a map (`?view=map`, issue #28), both narrowed by the filters (issue #63).
 */
export default async function EventSearchPage({ searchParams }: PageProps<"/events">) {
  const copy = EVENT_SEARCH_COPY[await getLocale()];
  return (
    <main className="mx-auto grid w-full max-w-7xl flex-1 content-start gap-5 px-4 py-5 md:gap-8 md:px-8 md:py-10">
      <Suspense fallback={<EventGridPlaceholder label={copy.loading} />}>
        <EventsView searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
