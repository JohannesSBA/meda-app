import Link from "next/link";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/locales";
import { PAGER_COPY, type Page } from "@/lib/pagination";

const LINK =
  "inline-flex min-h-11 items-center rounded-lg px-4 font-semibold text-clay ring-[1.5px] ring-current ring-inset transition-colors hover:bg-clay/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

/** Previous and next links under a server-paginated list. Renders nothing when everything fits on one page. */
export function Pager({
  page,
  hrefFor,
  locale = DEFAULT_LOCALE,
}: {
  page: Pick<Page<unknown>, "page" | "hasNextPage">;
  hrefFor: (page: number) => string;
  locale?: Locale;
}) {
  if (page.page === 1 && !page.hasNextPage) return null;
  const copy = PAGER_COPY[locale];
  return (
    <nav aria-label={copy.label} className="flex items-center justify-between gap-4 pt-6">
      {page.page > 1 ? (
        <Link href={hrefFor(page.page - 1)} className={LINK}>
          {copy.previous}
        </Link>
      ) : (
        <span />
      )}
      <span className="text-muted">{copy.pageOf(page.page)}</span>
      {page.hasNextPage ? (
        <Link href={hrefFor(page.page + 1)} className={LINK}>
          {copy.next}
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
