import Link from "next/link";
import { GridIcon, MapIcon } from "@/app/(app)/_components/icons";
import { EVENT_SEARCH_COPY } from "@/lib/event-search-copy";
import type { EventFilters } from "@/lib/events/filters";
import { eventSearchHref } from "@/lib/events/links";
import type { Locale } from "@/lib/i18n/locales";
import type { EventView } from "@/lib/routes";

const VIEWS = [
  { view: "list", Icon: GridIcon },
  { view: "map", Icon: MapIcon },
] as const;

/** Cards or the map, as two icons. The filters carry over to both. */
export function ViewToggle({ current, query, filters, locale }: { current: EventView; query: string; filters: EventFilters; locale: Locale }) {
  const copy = EVENT_SEARCH_COPY[locale].views;
  return (
    <nav aria-label={copy.label} className="flex shrink-0 rounded-full bg-ink/8 p-0.5">
      {VIEWS.map(({ view, Icon }) => (
        <Link
          key={view}
          href={eventSearchHref({ query, filters, view })}
          aria-label={copy[view]}
          aria-current={view === current ? "true" : undefined}
          className="grid size-11 place-items-center rounded-full text-muted focus-visible:outline-2 focus-visible:outline-ink aria-[current]:bg-ink aria-[current]:text-paper"
        >
          <Icon className="size-5" />
        </Link>
      ))}
    </nav>
  );
}
