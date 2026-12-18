import Link from "next/link";
import { EVENT_SEARCH_COPY } from "@/lib/event-search-copy";
import { eventFilterParams, NO_FILTERS, type EventFilters } from "@/lib/events/filters";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/locales";
import { EVENT_SEARCH_PATH, EVENT_VIEW_PARAM, type EventView } from "@/lib/routes";

/** List / Map switch. Plain links, so it works before JavaScript loads and keeps the URL shareable. Filters carry over to both views. */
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
  return (
    <nav aria-label={copy.label} className="flex gap-1 justify-self-start rounded-full bg-ink/6 p-1">
      {(["list", "map"] as const).map((view) => (
        <Link
          key={view}
          href={href(view)}
          aria-current={view === current ? "page" : undefined}
          className="min-h-10 rounded-full px-5 py-2 text-base font-semibold text-muted aria-[current=page]:bg-paper aria-[current=page]:text-ink aria-[current=page]:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          {copy[view]}
        </Link>
      ))}
    </nav>
  );
}
