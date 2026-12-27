"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentType } from "react";
import { BookingIcon, CalendarIcon, GuestsIcon, ListIcon, MoneyIcon, SettingsIcon } from "@/app/(app)/_components/icons";
import { useLocale } from "@/lib/i18n/locale-context";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { PARTNER_ROUTES } from "@/lib/routes";

type Tab = { name: "calendar" | "events" | "bookings" | "guests" | "money" | "settings"; Icon: ComponentType<{ className?: string }> };

const TABS: readonly Tab[] = [
  { name: "calendar", Icon: CalendarIcon },
  { name: "events", Icon: ListIcon },
  { name: "bookings", Icon: BookingIcon },
  { name: "guests", Icon: GuestsIcon },
  { name: "money", Icon: MoneyIcon },
  { name: "settings", Icon: SettingsIcon },
];

/** The calendar is the workspace's first page, so only its own address marks it as open. */
function isOpen(href: string, pathname: string): boolean {
  return pathname === href || (href !== PARTNER_ROUTES.calendar && pathname.startsWith(`${href}/`));
}

/** The workspace's sections, with the money for its owner only: a column beside the page, or a bar within thumb reach on phones. */
export function WorkspaceNav({ showsMoney }: { showsMoney: boolean }) {
  const copy = PARTNER_WORKSPACE_COPY[useLocale()].nav;
  const pathname = usePathname();
  const tabs = TABS.filter(({ name }) => showsMoney || name !== "money");
  return (
    <nav
      aria-label={copy.label}
      className="fixed inset-x-0 bottom-0 z-10 border-t border-rule bg-paper pb-[env(safe-area-inset-bottom)] md:sticky md:top-16 md:bottom-auto md:z-auto md:w-48 md:shrink-0 md:self-start md:border-0 md:py-12"
    >
      <ul className="grid auto-cols-fr grid-flow-col md:grid-flow-row md:auto-cols-auto md:grid-cols-1 md:gap-1">
        {tabs.map(({ name, Icon }) => {
          const href = PARTNER_ROUTES[name];
          const open = isOpen(href, pathname);
          return (
            <li key={name} className="min-w-0">
              <Link
                href={href}
                aria-current={open ? "page" : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-1 px-0.5 text-center text-xs font-medium transition-colors hover:bg-ink/6 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink md:min-h-11 md:flex-row md:justify-start md:gap-3 md:rounded-lg md:px-3 md:text-base ${open ? "font-semibold text-clay md:bg-clay/10" : "text-ink"}`}
              >
                <Icon className="size-6 shrink-0" />
                <span className="max-w-full truncate">{copy[name]}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
