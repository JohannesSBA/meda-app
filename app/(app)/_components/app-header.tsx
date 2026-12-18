import Link from "next/link";
import { Suspense } from "react";
import { HeaderAccount, HeaderAccountPlaceholder } from "@/app/(app)/_components/header-account";
import { HeaderAccountBoundary } from "@/app/(app)/_components/header-account-boundary";
import { SearchIcon } from "@/app/(app)/_components/icons";
import { NotificationsBell } from "@/app/(app)/_components/notifications-bell";
import { DASHBOARD_COPY } from "@/lib/dashboard-copy";
import { LANDING_COPY } from "@/lib/landing-copy";
import { EVENT_SEARCH_PARAM, EVENT_SEARCH_PATH, PUBLIC_ROUTES } from "@/lib/routes";
import { LanguageToggle } from "@/app/_components/language-switch";
import { getLocale } from "@/lib/i18n/server";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

/**
 * The header on every in-app screen: the Meda name and event search on the left, notifications
 * and the account menu on the right (or a sign-in link for visitors on public screens).
 */
export async function AppHeader() {
  const locale = await getLocale();
  const copy = DASHBOARD_COPY[locale].header;
  return (
    <header className="sticky top-0 z-10 border-b border-rule bg-paper">
      <div className="mx-auto flex min-h-16 max-w-7xl flex-wrap items-center gap-2 px-4 py-2.5 md:gap-x-6 md:px-8">
        {/* Home: the landing page for visitors, which sends signed-in people on to their dashboard. */}
        <Link
          href={PUBLIC_ROUTES.home}
          aria-label={copy.homeLabel}
          className={`font-title shrink-0 rounded-sm text-[1.75rem] md:text-3xl ${FOCUS}`}
        >
          {LANDING_COPY.brand}
        </Link>

        {/* A plain GET form, so search works before JavaScript loads (results page: issue #18).
            Its basis lets it wrap to a second row when someone enlarges the text, instead of overflowing. */}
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

        <div className="ml-auto flex shrink-0 items-center gap-0.5 md:gap-2">
          <LanguageToggle locale={locale} label={copy.language} />
          {/* Fallback holds the bell's space without showing a bell visitors may not get. */}
          <Suspense fallback={<span aria-hidden="true" className="size-11" />}>
            <NotificationsBell />
          </Suspense>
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

/**
 * Holds the header's place for the moment before the reader's language is known, so the page
 * doesn't jump when the header arrives. Shows only the brand, which reads the same in every language.
 */
export function AppHeaderFrame() {
  return (
    <header aria-busy="true" className="sticky top-0 z-10 border-b border-rule bg-paper">
      <div className="mx-auto flex min-h-16 max-w-7xl items-center px-4 py-2.5 md:px-8">
        <Link href={PUBLIC_ROUTES.home} className={`font-title shrink-0 rounded-sm text-[1.75rem] md:text-3xl ${FOCUS}`}>
          {LANDING_COPY.brand}
        </Link>
      </div>
    </header>
  );
}
