import Link from "next/link";
import { actionClassName } from "@/components/ui/action-styles";
import { EVENT_SEARCH_COPY } from "@/lib/event-search-copy";
import { categoryName, EVENT_CATEGORIES, kindName } from "@/lib/events/categories";
import { DATE_INPUT_PARAM, FILTER_PARAMS, hasFilters, PRICE_STEPS_ETB, type EventFilters } from "@/lib/events/filters";
import { formatEtb } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";
import { EVENT_SEARCH_PARAM, EVENT_SEARCH_PATH, EVENT_VIEW_PARAM, type EventView } from "@/lib/routes";

const FIELD = "grid min-w-0 gap-1 text-sm font-medium text-muted";
const CONTROL =
  "min-h-11 w-full rounded-lg border border-rule bg-paper px-3 text-base text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

/**
 * The browse filters (issue #63) for the list and the map. A plain GET form, so it works before
 * JavaScript loads and every filtered search is a link; the server reads it back with
 * parseEventFilters. The search text and the view ride along as hidden fields.
 */
export function EventFiltersForm({ filters, query, view, locale }: { filters: EventFilters; query: string; view: EventView; locale: Locale }) {
  const copy = EVENT_SEARCH_COPY[locale].filters;
  const kindValue = filters.kind ? ("category" in filters.kind ? filters.kind.category : filters.kind.kind) : "";
  const whenValue = typeof filters.when === "string" ? filters.when : "";
  const dateValue = filters.when && typeof filters.when !== "string" ? filters.when.date : "";
  const priceValue = filters.price === "free" ? "free" : filters.price ? String(filters.price.maxEtb) : "";
  const prices: number[] = [...PRICE_STEPS_ETB];
  // A shared link can ask for any amount; keep it selectable so the form shows what's applied.
  if (filters.price && filters.price !== "free" && !prices.includes(filters.price.maxEtb)) prices.push(filters.price.maxEtb);
  prices.sort((a, b) => a - b);

  const clear = new URLSearchParams();
  if (query) clear.set(EVENT_SEARCH_PARAM, query);
  if (view === "map") clear.set(EVENT_VIEW_PARAM, "map");
  const clearHref = clear.size > 0 ? `${EVENT_SEARCH_PATH}?${clear}` : EVENT_SEARCH_PATH;

  return (
    <form action={EVENT_SEARCH_PATH} method="get" aria-label={copy.label} className="grid gap-4 border-y border-rule py-4">
      {query ? <input type="hidden" name={EVENT_SEARCH_PARAM} value={query} /> : null}
      {view === "map" ? <input type="hidden" name={EVENT_VIEW_PARAM} value="map" /> : null}
      <div className="grid gap-3 min-[22rem]:grid-cols-2 md:grid-cols-4">
        <label className={`${FIELD} min-[22rem]:col-span-2 md:col-span-1`}>
          {copy.kind}
          <select name={FILTER_PARAMS.kind} defaultValue={kindValue} className={CONTROL}>
            <option value="">{copy.anyKind}</option>
            {EVENT_CATEGORIES.map((category) => (
              <optgroup key={category.id} label={categoryName(category, locale)}>
                {category.kinds.length > 1 ? <option value={category.id}>{copy.allOf(categoryName(category, locale))}</option> : null}
                {category.kinds.map((kind) => (
                  <option key={kind} value={kind}>
                    {kindName(kind, locale)}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <label className={FIELD}>
          {copy.when}
          <select name={FILTER_PARAMS.when} defaultValue={whenValue} className={CONTROL}>
            <option value="">{copy.anyTime}</option>
            <option value="today">{copy.today}</option>
            <option value="weekend">{copy.weekend}</option>
          </select>
        </label>
        <label className={FIELD}>
          {copy.date}
          <input type="date" name={DATE_INPUT_PARAM} defaultValue={dateValue} className={CONTROL} />
        </label>
        <label className={`${FIELD} min-[22rem]:col-span-2 md:col-span-1`}>
          {copy.price}
          <select name={FILTER_PARAMS.price} defaultValue={priceValue} className={CONTROL}>
            <option value="">{copy.anyPrice}</option>
            <option value="free">{copy.free}</option>
            {prices.map((birr) => (
              <option key={birr} value={birr}>
                {copy.upTo(formatEtb(birr * 100, locale))}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <label className="flex min-h-11 items-center gap-2 text-base">
          <input type="checkbox" name={FILTER_PARAMS.spots} value="1" defaultChecked={filters.hasSpots} className="size-5 accent-clay" />
          {copy.spots}
        </label>
        <div className="flex flex-wrap items-center gap-4 sm:ml-auto">
          {hasFilters(filters) ? (
            <Link
              href={clearHref}
              className="rounded-sm text-base font-semibold text-ink underline decoration-ink/40 underline-offset-4 hover:decoration-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              {copy.clear}
            </Link>
          ) : null}
          <button type="submit" className={actionClassName("primary")}>
            {copy.apply}
          </button>
        </div>
      </div>
    </form>
  );
}
