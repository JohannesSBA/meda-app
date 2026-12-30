import Link from "next/link";
import { CategoryIcon } from "@/app/(app)/_components/category-icon";
import { CompassIcon } from "@/app/(app)/_components/icons";
import { EVENT_SEARCH_COPY } from "@/lib/event-search-copy";
import { categoryName, categoryOf, EVENT_CATEGORIES } from "@/lib/events/categories";
import type { EventFilters, KindFilter } from "@/lib/events/filters";
import type { Locale } from "@/lib/i18n/locales";
import { eventSearchHref } from "@/lib/events/links";
import type { EventView } from "@/lib/routes";

const CHIP =
  "flex min-h-11 items-center gap-2 rounded-full bg-ink/8 pr-4 pl-3 text-base font-medium whitespace-nowrap transition-colors hover:bg-ink/12 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink aria-[current]:bg-ink aria-[current]:text-paper";

/** "Something else" is a catch-all for the form, not something to browse for. */
const SHOWN = EVENT_CATEGORIES.filter(({ id }) => id !== "other");

/** What kind of event to see, one press away. Scrolls sideways on phones. */
export function CategoryChips({ query, filters, view, locale }: { query: string; filters: EventFilters; view: EventView; locale: Locale }) {
  const copy = EVENT_SEARCH_COPY[locale].filters;
  const current = filters.kind && ("category" in filters.kind ? filters.kind.category : categoryOf(filters.kind.kind).id);
  const href = (kind: KindFilter | null) => eventSearchHref({ query, view, filters: { ...filters, kind } });
  return (
    <nav aria-label={copy.kind} className="-mx-4 overflow-x-auto [scrollbar-width:none] md:mx-0">
      <ul className="flex w-max gap-2 px-4 md:w-auto md:flex-wrap md:px-0">
        <li>
          <Link href={href(null)} aria-current={current ? undefined : "true"} className={CHIP}>
            <CompassIcon className="size-5" />
            {copy.allKinds}
          </Link>
        </li>
        {SHOWN.map((category) => (
          <li key={category.id}>
            <Link href={href({ category: category.id })} aria-current={current === category.id ? "true" : undefined} className={CHIP}>
              <CategoryIcon id={category.id} className="size-5" />
              {categoryName(category, locale)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
