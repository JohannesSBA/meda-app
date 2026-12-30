import { CheckIcon, ChevronDownIcon, PinIcon } from "@/app/(app)/_components/icons";
import { setCityAction } from "@/app/(app)/events/actions";
import { Sheet } from "@/components/ui/sheet";
import { EVENT_SEARCH_COPY } from "@/lib/event-search-copy";
import { CITIES, cityOf } from "@/lib/events/cities";
import type { EventFilters } from "@/lib/events/filters";
import { eventSearchParams } from "@/lib/events/links";
import type { Locale } from "@/lib/i18n/locales";
import type { EventView } from "@/lib/routes";

const SHEET_ID = "choose-city";

/** The city whose events show, and the list to change it. */
export function CityPicker({ query, filters, view, locale }: { query: string; filters: EventFilters; view: EventView; locale: Locale }) {
  const copy = EVENT_SEARCH_COPY[locale].city;
  const options = [{ id: "", name: copy.all }, ...CITIES.map(({ id, name }) => ({ id, name: name[locale] }))];
  const current = filters.city ?? "";
  return (
    <>
      <button
        type="button"
        popoverTarget={SHEET_ID}
        className="-ml-1 flex min-h-11 items-center gap-1.5 justify-self-start rounded-lg px-1 text-base font-semibold hover:bg-ink/6 focus-visible:outline-2 focus-visible:outline-ink"
      >
        <PinIcon className="size-5" />
        <span className="sr-only">{copy.label}</span>
        {filters.city ? cityOf(filters.city).name[locale] : copy.all}
        <ChevronDownIcon className="size-5 text-muted" />
      </button>
      <Sheet id={SHEET_ID} title={copy.choose} close={copy.close}>
        <form action={setCityAction}>
          <input type="hidden" name="search" value={eventSearchParams({ query, filters, view })} />
          <ul className="-mx-2">
            {options.map(({ id, name }) => (
              <li key={id}>
                <button
                  type="submit"
                  name="city"
                  value={id}
                  aria-current={id === current ? "true" : undefined}
                  className="flex min-h-12 w-full items-center justify-between gap-4 rounded-lg px-2 text-left text-base hover:bg-ink/6 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink aria-[current]:font-bold"
                >
                  {name}
                  {id === current ? <CheckIcon className="size-5" /> : null}
                </button>
              </li>
            ))}
          </ul>
        </form>
      </Sheet>
    </>
  );
}
