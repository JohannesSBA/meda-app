import Link from "next/link";
import { EventGrid } from "@/app/(app)/_components/event-grid";
import { EVENT_SEARCH_COPY } from "@/lib/event-search-copy";
import { loadSearchCards } from "@/lib/events/browse";
import type { EventCursor } from "@/lib/events/cursor";
import { eventFilterParams, hasFilters, NO_FILTERS, type EventFilters } from "@/lib/events/filters";
import { getLocale } from "@/lib/i18n/server";
import { EVENT_SEARCH_API, EVENT_SEARCH_PARAM, EVENT_SEARCH_PATH } from "@/lib/routes";

const TEXT_LINK =
  "justify-self-start rounded-sm text-base font-semibold text-clay underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

/** This search, with its filters, at the page's address or at the route that answers more of it. */
function searchUrl(path: string, query: string, filters: EventFilters): string {
  const params = new URLSearchParams();
  if (query) params.set(EVENT_SEARCH_PARAM, query);
  for (const [name, value] of eventFilterParams(filters)) params.set(name, value);
  const search = params.toString();
  return search ? `${path}?${search}` : path;
}

/** Searches on the server, narrowed by the filters, and shows the first cards; the grid loads the rest. */
export async function EventSearchResults({ query, filters, after }: { query: string; filters: EventFilters; after: EventCursor | null }) {
  const copy = EVENT_SEARCH_COPY[await getLocale()];
  const filtered = hasFilters(filters);
  const first = await loadSearchCards({ query, filters, after });
  const pageHref = searchUrl(EVENT_SEARCH_PATH, query, filters);
  // Only someone who followed the link before JavaScript loaded, or a copy of it, starts partway through the list.
  const fromStart = after ? (
    <Link href={pageHref} className={TEXT_LINK}>
      {copy.pastEnd.fromStart}
    </Link>
  ) : null;

  return (
    <>
      <div className="grid gap-1">
        <h1 className="font-title text-4xl break-words md:text-5xl">{query ? copy.resultsTitle(query) : copy.allTitle}</h1>
        <p className="text-base text-muted">{copy.matchHint}</p>
      </div>

      {first.events.length > 0 ? (
        <>
          {fromStart}
          <EventGrid first={first} source={searchUrl(EVENT_SEARCH_API, query, filters)} pageHref={pageHref} />
        </>
      ) : after ? (
        <div className="grid max-w-prose gap-2 border-t border-rule pt-6">
          <h2 className="text-xl font-semibold">{copy.pastEnd.title}</h2>
          <p className="text-base text-muted">{copy.pastEnd.body}</p>
          {fromStart}
        </div>
      ) : (
        <div className="grid max-w-prose gap-2 border-t border-rule pt-6">
          <h2 className="text-xl font-semibold">{filtered ? copy.filters.emptyTitle : query ? copy.empty.title(query) : copy.noEvents.title}</h2>
          <p className="text-base text-muted">{filtered ? copy.filters.emptyBody : query ? copy.empty.body : copy.noEvents.body}</p>
          {filtered ? (
            <Link href={searchUrl(EVENT_SEARCH_PATH, query, NO_FILTERS)} className={TEXT_LINK}>
              {copy.filters.clear}
            </Link>
          ) : query ? (
            <Link href={EVENT_SEARCH_PATH} className={TEXT_LINK}>
              {copy.empty.showAll}
            </Link>
          ) : null}
        </div>
      )}
    </>
  );
}
