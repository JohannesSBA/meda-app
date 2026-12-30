"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentType } from "react";
import { CompassIcon, GuestsIcon, PersonIcon, TicketIcon } from "@/app/(app)/_components/icons";
import { DASHBOARD_COPY } from "@/lib/dashboard-copy";
import { useLocale } from "@/lib/i18n/locale-context";
import { EVENT_SEARCH_PATH, SIGNED_IN_ROUTES } from "@/lib/routes";

type Tab = { name: "explore" | "myEvents" | "groups" | "profile"; href: string; Icon: ComponentType<{ className?: string }>; /** Other screens that belong to it. */ also?: readonly string[] };

const TABS: readonly Tab[] = [
  { name: "explore", href: EVENT_SEARCH_PATH, Icon: CompassIcon, also: ["/people"] },
  { name: "myEvents", href: SIGNED_IN_ROUTES.myEvents, Icon: TicketIcon, also: [SIGNED_IN_ROUTES.tickets] },
  { name: "groups", href: SIGNED_IN_ROUTES.myGroups, Icon: GuestsIcon },
  { name: "profile", href: SIGNED_IN_ROUTES.profile, Icon: PersonIcon, also: [SIGNED_IN_ROUTES.settings] },
];

/** Running one's own event belongs with one's events, though its address sits under Explore's. */
const HOSTING = new RegExp(`^${EVENT_SEARCH_PATH}/[^/]+/(manage|check-in)(/|$)`);

const isUnder = (path: string, pathname: string) => pathname === path || pathname.startsWith(`${path}/`);

/**
 * The main places within thumb reach on phones, whatever the page is scrolled to. Wider screens have the
 * header's menu. Explore isn't there while `canBrowse` is false (MED-59).
 */
export function TabBar({ canBrowse }: { canBrowse: boolean }) {
  const copy = DASHBOARD_COPY[useLocale()].tabs;
  const pathname = usePathname();
  return (
    <nav
      aria-label={copy.label}
      data-tab-bar
      className="fixed inset-x-0 bottom-0 z-20 border-t border-rule bg-paper pb-[env(safe-area-inset-bottom)] in-[:root:has([data-action-dock])]:border-t-0 md:hidden"
    >
      <ul className="grid auto-cols-fr grid-flow-col">
        {TABS.filter(({ name }) => canBrowse || name !== "explore").map(({ name, href, Icon, also = [] }) => {
          const isOpen = HOSTING.test(pathname) ? name === "myEvents" : [href, ...also].some((path) => isUnder(path, pathname));
          return (
            <li key={name} className="min-w-0">
              <Link
                href={href}
                aria-current={isOpen ? "page" : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 text-center text-xs focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink ${isOpen ? "font-bold text-ink" : "font-medium text-muted"}`}
              >
                <span className={`grid h-7 w-14 place-items-center rounded-full ${isOpen ? "bg-ink/10" : ""}`}>
                  <Icon className="size-6" />
                </span>
                <span className="max-w-full truncate">{copy[name]}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
