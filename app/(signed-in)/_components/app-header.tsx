import Link from "next/link";
import { Suspense } from "react";
import { HeaderAccount, HeaderAccountPlaceholder } from "@/app/(signed-in)/_components/header-account";
import { HeaderAccountBoundary } from "@/app/(signed-in)/_components/header-account-boundary";
import { BellIcon, SearchIcon } from "@/app/(signed-in)/_components/icons";
import { DASHBOARD_COPY } from "@/lib/dashboard-copy";
import { LANDING_COPY } from "@/lib/landing-copy";
import { EVENT_SEARCH_PARAM, EVENT_SEARCH_PATH, SIGNED_IN_ROUTES } from "@/lib/routes";

const copy = DASHBOARD_COPY.header;
const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

/**
 * The header on every signed-in screen: the Meda name and event search on the left,
 * notifications and the account menu on the right.
 */
export function AppHeader() {
  return (
    <header className="sticky top-0 z-10 border-b border-rule bg-paper">
      <div className="mx-auto flex min-h-16 max-w-7xl flex-wrap items-center gap-2 px-4 py-2.5 md:gap-x-6 md:px-8">
        <Link
          href={SIGNED_IN_ROUTES.dashboard}
          aria-label={copy.homeLabel}
          className={`font-title shrink-0 rounded-sm text-[1.75rem] md:text-3xl ${FOCUS}`}
        >
          {LANDING_COPY.brand}
        </Link>

        {/* A plain GET form, so search works before JavaScript loads (results page: issue #18).
            Its basis lets it wrap to a second row when someone enlarges the text, instead of overflowing. */}
        <form action={EVENT_SEARCH_PATH} method="get" role="search" className="min-w-0 flex-1 basis-36 md:max-w-md">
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

        <div className="ml-auto flex shrink-0 items-center gap-1 md:gap-2">
          <Link
            href={SIGNED_IN_ROUTES.notifications}
            aria-label={copy.notifications}
            className={`grid size-11 place-items-center rounded-full text-ink transition-colors hover:bg-ink/6 ${FOCUS}`}
          >
            <BellIcon />
          </Link>
          {/* The layout has no error.tsx above it, so a failed session lookup is caught here. */}
          <HeaderAccountBoundary>
            <Suspense fallback={<HeaderAccountPlaceholder label={copy.loadingAccount} />}>
              <HeaderAccount />
            </Suspense>
          </HeaderAccountBoundary>
        </div>
      </div>
    </header>
  );
}
