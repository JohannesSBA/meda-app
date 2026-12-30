import Link from "next/link";
import { FilterIcon } from "@/app/(app)/_components/icons";
import { FIELD } from "@/app/auth/_components/field-styles";
import { actionClassName } from "@/components/ui/action-styles";
import { ChoiceChips } from "@/components/ui/choice-chips";
import { Sheet } from "@/components/ui/sheet";
import { EVENT_SEARCH_COPY } from "@/lib/event-search-copy";
import { categoryName, EVENT_CATEGORIES, kindName } from "@/lib/events/categories";
import { countFilters, DATE_INPUT_PARAM, FILTER_PARAMS, NO_FILTERS, PRICE_STEPS_ETB, type EventFilters } from "@/lib/events/filters";
import { eventSearchHref } from "@/lib/events/links";
import { formatEtb } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";
import { EVENT_SEARCH_PARAM, EVENT_SEARCH_PATH, EVENT_VIEW_PARAM, type EventView } from "@/lib/routes";

const SHEET_ID = "event-filters";

/**
 * When, what it costs and the exact type (issue #63), behind one button for the list and the map. A
 * plain GET form, so it works before JavaScript loads and every filtered search is a link; the server
 * reads it back with parseEventFilters.
 */
export function EventFiltersSheet({ filters, query, view, locale }: { filters: EventFilters; query: string; view: EventView; locale: Locale }) {
  const copy = EVENT_SEARCH_COPY[locale].filters;
  const count = countFilters(filters);
  const kind = filters.kind ? ("category" in filters.kind ? filters.kind.category : filters.kind.kind) : "";
  const when = filters.when === null ? "" : typeof filters.when === "string" ? filters.when : "date";
  const date = filters.when && typeof filters.when !== "string" ? filters.when.date : "";
  const price = filters.price === null ? "" : filters.price === "free" ? "free" : String(filters.price.maxEtb);
  const prices: number[] = [...PRICE_STEPS_ETB];
  // A shared link can ask for any amount; keep it selectable so the form shows what's applied.
  if (filters.price && filters.price !== "free" && !prices.includes(filters.price.maxEtb)) prices.push(filters.price.maxEtb);
  prices.sort((a, b) => a - b);

  return (
    <>
      <button
        type="button"
        popoverTarget={SHEET_ID}
        aria-label={count > 0 ? copy.openWith(count) : copy.label}
        className="relative inline-flex min-h-12 min-w-12 shrink-0 items-center justify-center gap-2 rounded-full bg-ink/8 text-base font-semibold hover:bg-ink/12 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink md:px-5"
      >
        <FilterIcon className="size-5" />
        <span className="hidden md:inline">{copy.open}</span>
        {count > 0 ? (
          <span className="grid size-5 place-items-center rounded-full bg-ink text-xs font-bold text-paper tabular-nums max-md:absolute max-md:-top-0.5 max-md:-right-0.5">{count}</span>
        ) : null}
      </button>
      <Sheet id={SHEET_ID} title={copy.label} close={copy.close}>
        <form action={EVENT_SEARCH_PATH} method="get" aria-label={copy.label} className="grid gap-6">
          {query ? <input type="hidden" name={EVENT_SEARCH_PARAM} value={query} /> : null}
          {/* A link's own city isn't the remembered one, so it has to come along. */}
          {filters.city ? <input type="hidden" name={FILTER_PARAMS.city} value={filters.city} /> : null}
          {view === "map" ? <input type="hidden" name={EVENT_VIEW_PARAM} value="map" /> : null}
          <ChoiceChips
            legend={copy.when}
            name={FILTER_PARAMS.when}
            value={when}
            options={[
              { value: "", text: copy.anyTime },
              { value: "today", text: copy.today },
              { value: "weekend", text: copy.weekend },
              { value: "date", text: copy.date },
            ]}
          >
            {/* Shows only for "Pick a date". appearance-none stops iPhones from making it wider than the sheet. */}
            <input
              type="date"
              name={DATE_INPUT_PARAM}
              aria-label={copy.dateLabel}
              defaultValue={date}
              className={`${FIELD} hidden min-w-0 appearance-none group-has-[[value=date]:checked]/chips:block`}
            />
          </ChoiceChips>
          <ChoiceChips
            legend={copy.price}
            name={FILTER_PARAMS.price}
            value={price}
            options={[
              { value: "", text: copy.anyPrice },
              { value: "free", text: copy.free },
              ...prices.map((birr) => ({ value: String(birr), text: copy.upTo(formatEtb(birr * 100, locale)) })),
            ]}
          />
          <label className="grid gap-2.5 text-base font-semibold">
            {copy.kind}
            <select name={FILTER_PARAMS.kind} defaultValue={kind} className={`${FIELD} font-normal`}>
              <option value="">{copy.anyKind}</option>
              {EVENT_CATEGORIES.map((category) => (
                <optgroup key={category.id} label={categoryName(category, locale)}>
                  {category.kinds.length > 1 ? <option value={category.id}>{copy.allOf(categoryName(category, locale))}</option> : null}
                  {category.kinds.map((name) => (
                    <option key={name} value={name}>
                      {kindName(name, locale)}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <label className="flex min-h-11 items-center gap-3 text-base">
            <input type="checkbox" name={FILTER_PARAMS.spots} value="1" defaultChecked={filters.hasSpots} className="size-5 accent-ink" />
            {copy.spots}
          </label>
          <div className="flex gap-3 *:flex-1">
            {count > 0 ? (
              <Link href={eventSearchHref({ query, view, filters: { ...NO_FILTERS, city: filters.city } })} className={actionClassName("quiet")}>
                {copy.clear}
              </Link>
            ) : null}
            <button type="submit" className={actionClassName("primary")}>
              {copy.apply}
            </button>
          </div>
        </form>
      </Sheet>
    </>
  );
}
