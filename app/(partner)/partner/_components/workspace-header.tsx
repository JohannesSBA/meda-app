import Link from "next/link";
import { Suspense } from "react";
import { HeaderAccount, HeaderAccountPlaceholder } from "@/app/(app)/_components/header-account";
import { HeaderAccountBoundary } from "@/app/(app)/_components/header-account-boundary";
import { NotificationsBell } from "@/app/(app)/_components/notifications-bell";
import { LanguageToggle } from "@/app/_components/language-switch";
import { Brand } from "@/components/ui/brand";
import { DASHBOARD_COPY } from "@/lib/dashboard-copy";
import { getLocale } from "@/lib/i18n/server";
import { PARTNER_ROUTES } from "@/lib/routes";

/** The partner's name in place of event search: nothing here leads to the regular pages. */
export async function WorkspaceHeader({ name }: { name: string }) {
  const locale = await getLocale();
  const copy = DASHBOARD_COPY[locale].header;
  return (
    <header className="sticky top-0 z-10 border-b border-rule bg-paper">
      <div className="mx-auto flex min-h-16 max-w-7xl flex-wrap items-center gap-2 px-4 py-2.5 md:gap-x-6 md:px-8">
        <Link
          href={PARTNER_ROUTES.calendar}
          className="tap-area flex min-w-0 flex-1 basis-32 items-center gap-3 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          <span className="font-title shrink-0 text-[1.75rem] md:text-3xl">
            <Brand compact />
          </span>
          <span className="truncate text-base font-semibold md:text-lg">{name}</span>
        </Link>
        <div className="ml-auto flex shrink-0 items-center gap-0.5 md:gap-2">
          <LanguageToggle locale={locale} label={copy.language} />
          <Suspense fallback={<span aria-hidden="true" className="size-11" />}>
            <NotificationsBell href={PARTNER_ROUTES.notifications} />
          </Suspense>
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
