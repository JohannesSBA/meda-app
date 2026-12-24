import { SearchIcon } from "@/app/(app)/_components/icons";
import { DASHBOARD_COPY } from "@/lib/dashboard-copy";
import { getLocale } from "@/lib/i18n/server";
import { canUsePublicSide } from "@/lib/public-side";
import { EVENT_SEARCH_PARAM, EVENT_SEARCH_PATH } from "@/lib/routes";

/**
 * A plain GET form, so search works before JavaScript loads (results page: issue #18). Its basis lets
 * it wrap to a second row when someone enlarges the text, instead of overflowing. Not there while the
 * public side is off (MED-59), when there is nothing to search.
 */
export async function HeaderSearch() {
  if (!(await canUsePublicSide())) return null;
  const copy = DASHBOARD_COPY[await getLocale()].header;
  return (
    <form action={EVENT_SEARCH_PATH} method="get" role="search" className="min-w-0 flex-1 basis-28 md:max-w-md">
      <label className="relative block">
        <span className="sr-only">{copy.searchLabel}</span>
        <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-5 -translate-y-1/2 text-muted" />
        <input
          type="search"
          name={EVENT_SEARCH_PARAM}
          placeholder={copy.searchPlaceholder}
          enterKeyHint="search"
          className="h-11 w-full rounded-lg bg-ink/6 pr-3 pl-9 text-base placeholder:text-muted focus-visible:bg-paper focus-visible:outline-2 focus-visible:outline-ink"
        />
      </label>
      <button type="submit" className="sr-only">
        {copy.searchSubmit}
      </button>
    </form>
  );
}
