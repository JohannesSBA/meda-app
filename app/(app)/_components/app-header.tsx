import Link from "next/link";
import { Suspense } from "react";
import { HeaderAccount, HeaderAccountPlaceholder } from "@/app/(app)/_components/header-account";
import { HeaderAccountBoundary } from "@/app/(app)/_components/header-account-boundary";
import { HeaderSearch } from "@/app/(app)/_components/header-search";
import { NotificationsBell } from "@/app/(app)/_components/notifications-bell";
import { Brand } from "@/components/ui/brand";
import { DASHBOARD_COPY } from "@/lib/dashboard-copy";
import { PUBLIC_ROUTES } from "@/lib/routes";
import { LanguageToggle } from "@/app/_components/language-switch";
import { getLocale } from "@/lib/i18n/server";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

/**
 * The header on every in-app screen: the Meda name and event search on the left, notifications
 * and the account menu on the right (or a sign-in link for visitors on public screens). On phones the
 * tab bar has the main places, so the search and a regular account's menu aren't here.
 */
export async function AppHeader() {
  const locale = await getLocale();
  const copy = DASHBOARD_COPY[locale].header;
  return (
    <header className="sticky top-0 z-10 border-b border-rule bg-paper">
      <div className="mx-auto flex min-h-14 max-w-7xl flex-wrap items-center gap-2 px-4 py-1.5 md:min-h-16 md:gap-x-6 md:px-8">
        {/* Home: the landing page for visitors, which sends signed-in people on to their dashboard. */}
        <Link
          href={PUBLIC_ROUTES.home}
          aria-label={copy.homeLabel}
          className={`tap-area font-title shrink-0 rounded-sm text-[1.75rem] md:text-3xl ${FOCUS}`}
        >
          <Brand compact />
        </Link>

        {/* Holds the search's place until it's known whether this visitor can browse. */}
        <Suspense fallback={<div className="hidden max-w-md flex-1 md:block" />}>
          <HeaderSearch />
        </Suspense>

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
      <div className="mx-auto flex min-h-14 max-w-7xl items-center px-4 py-1.5 md:min-h-16 md:px-8">
        <Link href={PUBLIC_ROUTES.home} className={`tap-area font-title shrink-0 rounded-sm text-[1.75rem] md:text-3xl ${FOCUS}`}>
          <Brand compact />
        </Link>
      </div>
    </header>
  );
}
