import Link from "next/link";
import { TEXT_LINK } from "@/app/auth/_components/field-styles";
import type { Locale } from "@/lib/i18n/locales";
import type { WorkspaceView } from "@/lib/organizations/workspace-queries";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";

/** Shared by the workspace's lists of events, bookings and guests. */

/** `?view=past`, or upcoming for anything else. */
export function parseView(value: string | string[] | undefined): WorkspaceView {
  return value === "past" ? "past" : "upcoming";
}

/** A list's address, leaving out what is already the default. */
export function listHref(path: string, { view = "upcoming", page = 1, day, q, seriesId }: { view?: WorkspaceView; page?: number; day?: string; q?: string; seriesId?: string }): string {
  const params = new URLSearchParams();
  if (view === "past") params.set("view", view);
  if (day) params.set("day", day);
  if (q) params.set("q", q);
  if (seriesId) params.set("series", seriesId);
  if (page > 1) params.set("page", String(page));
  return params.size > 0 ? `${path}?${params}` : path;
}

/** Switches a list between upcoming and past events. */
export function ViewLinks({ path, current, seriesId, locale }: { path: string; current: WorkspaceView; seriesId?: string; locale: Locale }) {
  const copy = PARTNER_WORKSPACE_COPY[locale].views;
  return (
    <nav aria-label={copy.label} className="flex flex-wrap gap-1 justify-self-start rounded-lg bg-ink/6 p-1">
      {(["upcoming", "past"] as const).map((view) => (
        <Link
          key={view}
          href={listHref(path, { view, seriesId })}
          aria-current={view === current ? "page" : undefined}
          className={`flex min-h-11 items-center rounded-md px-4 text-base font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${view === current ? "bg-paper shadow-sm shadow-ink/10" : "text-muted hover:text-ink"}`}
        >
          {copy[view]}
        </Link>
      ))}
    </nav>
  );
}

/** Says a list is empty, or that the page asked for is past its end. */
export function EmptyList({ page, firstPage, empty, locale }: { page: number; firstPage: string; empty: { title: string; body: string }; locale: Locale }) {
  const { pastEnd } = PARTNER_WORKSPACE_COPY[locale];
  return (
    <div className="grid max-w-prose gap-2 border-t border-rule pt-6">
      <h2 className="text-xl font-semibold">{page > 1 ? pastEnd.title(page) : empty.title}</h2>
      {page > 1 ? (
        <Link href={firstPage} className={`${TEXT_LINK} justify-self-start`}>
          {pastEnd.firstPage}
        </Link>
      ) : (
        <p className="text-base text-muted">{empty.body}</p>
      )}
    </div>
  );
}
