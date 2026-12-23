import { ViewLinks } from "@/components/ui/view-links";
import { EVENT_SEARCH_COPY } from "@/lib/event-search-copy";
import { eventFilterParams, NO_FILTERS, type EventFilters } from "@/lib/events/filters";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/locales";
import { EVENT_SEARCH_PATH, EVENT_VIEW_PARAM, type EventView } from "@/lib/routes";

/** Cards / map switch. Filters carry over to both views. */
export function ViewToggle({
  current,
  query,
  filters = NO_FILTERS,
  locale = DEFAULT_LOCALE,
}: {
  current: EventView;
  query: string;
  filters?: EventFilters;
  locale?: Locale;
}) {
  const copy = EVENT_SEARCH_COPY[locale].views;
  const href = (view: EventView) => {
    const params = new URLSearchParams();
    if (query && view === "list") params.set("q", query);
    if (view === "map") params.set(EVENT_VIEW_PARAM, "map");
    for (const [name, value] of eventFilterParams(filters)) params.set(name, value);
    const search = params.toString();
    return search ? `${EVENT_SEARCH_PATH}?${search}` : EVENT_SEARCH_PATH;
  };
  return <ViewLinks label={copy.label} links={(["list", "map"] as const).map((view) => ({ href: href(view), text: copy[view], isCurrent: view === current }))} />;
}
