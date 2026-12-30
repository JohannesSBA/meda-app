import { eventFilterParams, type EventFilters } from "@/lib/events/filters";
import { EVENT_SEARCH_PARAM, EVENT_SEARCH_PATH, EVENT_VIEW_PARAM, type EventView } from "@/lib/routes";

type EventSearch = { query: string; filters: EventFilters; view?: EventView };

/** A search of the events as URL params, without the leading "?". */
export function eventSearchParams({ query, filters, view = "list" }: EventSearch): string {
  const params = new URLSearchParams();
  // The map shows everything in view: only the list searches by words.
  if (query && view === "list") params.set(EVENT_SEARCH_PARAM, query);
  if (view === "map") params.set(EVENT_VIEW_PARAM, "map");
  for (const [name, value] of eventFilterParams(filters)) params.set(name, value);
  return params.toString();
}

/** That search at the events page, or at another address that reads the same params. */
export function eventSearchHref(search: EventSearch, path: string = EVENT_SEARCH_PATH): string {
  const params = eventSearchParams(search);
  return params ? `${path}?${params}` : path;
}
