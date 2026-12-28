import Link from "next/link";
import { LONE_LINK } from "@/components/ui/link-styles";
import { ViewLinks } from "@/components/ui/view-links";
import type { Locale } from "@/lib/i18n/locales";
import type { WorkspaceView } from "@/lib/organizations/event-filter";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";

/** Shared by the workspace's lists of events, bookings and guests. Events have more to keep in their address: `eventsHref`. */

/** A list's address, leaving out what is already the default. */
export function listHref(path: string, { view = "upcoming", page = 1, q }: { view?: WorkspaceView; page?: number; q?: string }): string {
  const params = new URLSearchParams();
  if (view === "past") params.set("view", view);
  if (q) params.set("q", q);
  if (page > 1) params.set("page", String(page));
  return params.size > 0 ? `${path}?${params}` : path;
}

/** Switches a list between upcoming and past events. */
export function PeriodLinks({ current, hrefFor, locale }: { current: WorkspaceView; hrefFor: (view: WorkspaceView) => string; locale: Locale }) {
  const copy = PARTNER_WORKSPACE_COPY[locale].views;
  return <ViewLinks label={copy.label} links={(["upcoming", "past"] as const).map((view) => ({ href: hrefFor(view), text: copy[view], isCurrent: view === current }))} />;
}

/** Says a list is empty, or that the page asked for is past its end. */
export function EmptyList({ page, firstPage, empty, locale }: { page: number; firstPage: string; empty: { title: string; body: string }; locale: Locale }) {
  const { pastEnd } = PARTNER_WORKSPACE_COPY[locale];
  return (
    <div className="grid max-w-prose gap-2 border-t border-rule pt-6">
      <h2 className="text-xl font-semibold">{page > 1 ? pastEnd.title(page) : empty.title}</h2>
      {page > 1 ? (
        <Link href={firstPage} className={LONE_LINK}>
          {pastEnd.firstPage}
        </Link>
      ) : (
        <p className="text-base text-muted">{empty.body}</p>
      )}
    </div>
  );
}
