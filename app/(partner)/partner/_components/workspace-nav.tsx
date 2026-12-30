"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentType } from "react";
import { BookingIcon, CalendarIcon, GuestsIcon, ListIcon, ReportsIcon, SettingsIcon } from "@/app/(app)/_components/icons";
import { useLocale } from "@/lib/i18n/locale-context";
import { may, type Access, type Permission } from "@/lib/organizations/rules";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { PARTNER_ROUTES } from "@/lib/routes";

type Tab = { name: "calendar" | "events" | "bookings" | "guests" | "reports" | "money" | "settings"; Icon: ComponentType<{ className?: string }>; needs?: Permission };

const TABS: readonly Tab[] = [
  { name: "calendar", Icon: CalendarIcon, needs: "takeBookings" },
  { name: "events", Icon: ListIcon, needs: "takeBookings" },
  { name: "bookings", Icon: BookingIcon, needs: "takeBookings" },
  { name: "guests", Icon: GuestsIcon, needs: "takeBookings" },
  { name: "reports", Icon: ReportsIcon, needs: "seeReports" },
  { name: "money", Icon: ReportsIcon, needs: "recordMoney" },
  { name: "settings", Icon: SettingsIcon },
];

const isUnder = (path: string, pathname: string) => pathname === path || pathname.startsWith(`${path}/`);

/** The calendar is the workspace's first page, so only its own address marks it as open. For those who see the reports, money is a part of them. */
function isOpen(name: Tab["name"], pathname: string): boolean {
  if (name === "calendar") return pathname === PARTNER_ROUTES.calendar;
  return isUnder(PARTNER_ROUTES[name], pathname) || (name === "reports" && isUnder(PARTNER_ROUTES.money, pathname));
}

/** The workspace's sections, those someone's role includes: a column beside the page, or a bar within thumb reach on phones. */
export function WorkspaceNav({ access }: { access: Access }) {
  const copy = PARTNER_WORKSPACE_COPY[useLocale()].nav;
  const pathname = usePathname();
  const seesReports = may(access, "seeReports");
  const tabs = TABS.filter(({ name, needs }) => (!needs || may(access, needs)) && !(name === "money" && seesReports));
  return (
    <nav
      aria-label={copy.label}
      data-tab-bar
      className="fixed inset-x-0 bottom-0 z-20 border-t border-rule bg-paper pb-[env(safe-area-inset-bottom)] max-md:in-[:root:has([data-action-dock])]:border-t-0 md:sticky md:top-16 md:bottom-auto md:z-auto md:w-48 md:shrink-0 md:self-start md:border-0 md:py-12"
    >
      <ul className="grid auto-cols-fr grid-flow-col md:grid-flow-row md:auto-cols-auto md:grid-cols-1 md:gap-1">
        {tabs.map(({ name, Icon }) => {
          const href = PARTNER_ROUTES[name];
          const open = isOpen(name, pathname);
          return (
            <li key={name} className="min-w-0">
              <Link
                href={href}
                aria-current={open ? "page" : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-1 px-0.5 text-center text-xs font-medium transition-colors hover:text-ink md:hover:bg-ink/6 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink md:min-h-11 md:flex-row md:justify-start md:gap-3 md:rounded-lg md:px-3 md:text-base ${open ? "font-bold text-ink md:bg-ink md:text-paper md:hover:bg-ink" : "text-muted"}`}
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
