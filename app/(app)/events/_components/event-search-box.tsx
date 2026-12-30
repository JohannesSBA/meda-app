import { SearchIcon } from "@/app/(app)/_components/icons";
import { DASHBOARD_COPY } from "@/lib/dashboard-copy";
import { eventFilterParams, type EventFilters } from "@/lib/events/filters";
import type { Locale } from "@/lib/i18n/locales";
import { EVENT_SEARCH_PARAM, EVENT_SEARCH_PATH } from "@/lib/routes";

/** The search on phones, where the header has no room for one. A plain form, so it works before JavaScript loads. */
export function EventSearchBox({ query, filters, locale }: { query: string; filters: EventFilters; locale: Locale }) {
  const copy = DASHBOARD_COPY[locale].header;
  return (
    <form role="search" aria-label={copy.searchLabel} action={EVENT_SEARCH_PATH} method="get" className="relative min-w-0 flex-1 md:hidden">
      {eventFilterParams(filters).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <SearchIcon className="pointer-events-none absolute inset-y-0 left-3.5 my-auto size-5 text-muted" />
      <input
        type="search"
        name={EVENT_SEARCH_PARAM}
        defaultValue={query}
        aria-label={copy.searchLabel}
        placeholder={copy.searchLabel}
        enterKeyHint="search"
        className="min-h-12 w-full rounded-full border border-field bg-paper pr-4 pl-11 text-base placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink"
      />
    </form>
  );
}
