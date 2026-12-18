import Link from "next/link";
import { PAGER_COPY, type Page } from "@/lib/pagination";

const LINK =
  "inline-flex min-h-11 items-center rounded-lg px-4 font-semibold text-clay ring-[1.5px] ring-current ring-inset transition-colors hover:bg-clay/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

/** Previous and next links under a server-paginated list. Renders nothing when everything fits on one page. */
export function Pager({ page, hrefFor }: { page: Pick<Page<unknown>, "page" | "hasNextPage">; hrefFor: (page: number) => string }) {
  if (page.page === 1 && !page.hasNextPage) return null;
  return (
    <nav aria-label={PAGER_COPY.label} className="flex items-center justify-between gap-4 pt-6">
      {page.page > 1 ? (
        <Link href={hrefFor(page.page - 1)} className={LINK}>
          {PAGER_COPY.previous}
        </Link>
      ) : (
        <span />
      )}
      <span className="text-muted">{PAGER_COPY.pageOf(page.page)}</span>
      {page.hasNextPage ? (
        <Link href={hrefFor(page.page + 1)} className={LINK}>
          {PAGER_COPY.next}
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
