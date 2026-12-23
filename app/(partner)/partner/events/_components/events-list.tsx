import Link from "next/link";
import { EmptyList, listHref, parseView, ViewLinks } from "@/app/(partner)/partner/_components/lists";
import { TEXT_LINK } from "@/app/auth/_components/field-styles";
import { actionClassName } from "@/components/ui/action-styles";
import { Pager } from "@/components/ui/pager";
import { EVENT_FORM_COPY } from "@/lib/event-form-copy";
import { formatDay, formatEtb, formatShortDate, formatTime, formatTimeRange } from "@/lib/format";
import { getLocale } from "@/lib/i18n/server";
import type { Locale } from "@/lib/i18n/locales";
import { parseDay } from "@/lib/organizations/calendar";
import { loadWorkspaceEvents, loadWorkspaceSeries, requireWorkspace } from "@/lib/organizations/workspace";
import type { WorkspaceEvent } from "@/lib/organizations/workspace-queries";
import { parsePage } from "@/lib/pagination";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { PARTNER_ROUTES, partnerEventPath } from "@/lib/routes";
import { describePattern, SERIES_COPY } from "@/lib/series-copy";

type Copy = (typeof PARTNER_WORKSPACE_COPY)[Locale];

function statusOf(event: WorkspaceEvent, copy: Copy): string | null {
  if (event.cancelledAt) return copy.eventStatus.cancelled;
  if (event.reviewHeldAt) return copy.eventStatus.review;
  if (event.salesPausedAt) return copy.eventStatus.salesPaused;
  return null;
}

function EventItem({ event, copy, locale }: { event: WorkspaceEvent; copy: Copy; locale: Locale }) {
  const iso = event.startsAt.toISOString();
  const status = statusOf(event, copy);
  return (
    <li className="relative grid gap-x-6 gap-y-1 py-4 hover:bg-clay/5 sm:grid-cols-[12rem_1fr_auto] md:px-2">
      <p className="text-base">
        <time dateTime={iso} className="font-medium">
          {formatShortDate(iso, locale)}
          <span className="block font-normal text-muted tabular-nums">{formatTimeRange(iso, event.durationMinutes, locale)}</span>
        </time>
      </p>
      <div className="grid min-w-0 content-start gap-0.5">
        <Link
          href={partnerEventPath(event.id)}
          className="text-lg font-semibold break-words after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-ink"
        >
          {event.title}
        </Link>
        <p className="text-base break-words text-muted">
          {event.venue} · {formatEtb(event.priceSantim, locale)} · {EVENT_FORM_COPY[locale].visibility.options[event.visibility].label}
          {event.seriesId ? ` · ${SERIES_COPY[locale].mark}` : null}
        </p>
        {status ? <p className="text-base font-semibold text-clay">{status}</p> : null}
      </div>
      <p className="text-base font-medium tabular-nums sm:text-right">{copy.spotsBooked(event.spotsTaken, event.capacity)}</p>
    </li>
  );
}

/** The partner's upcoming or past events, all of them or one series' (MED-53), or everything on the day picked in the calendar. */
export async function EventsList({ searchParams }: { searchParams: PageProps<"/partner/events">["searchParams"] }) {
  const [params, workspace, locale] = await Promise.all([searchParams, requireWorkspace(), getLocale()]);
  const copy = PARTNER_WORKSPACE_COPY[locale];
  const path = PARTNER_ROUTES.events;
  const day = parseDay(params.day) ?? undefined;
  const view = parseView(params.view);
  const now = new Date();
  const series = !day && typeof params.series === "string" ? await loadWorkspaceSeries({ organizationId: workspace.organizationId, seriesId: params.series, now }) : null;
  const chosen = day ? { day } : { view, seriesId: series?.id };
  const heading = series?.title ?? (day ? copy.events.onDay(formatDay(day, locale)) : null);
  const events = await loadWorkspaceEvents({ organizationId: workspace.organizationId, when: chosen, page: parsePage(params.page), now });

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {heading ? (
          <div className="grid gap-1">
            <h2 className="text-xl font-semibold">{heading}</h2>
            {series ? <p className="text-base text-muted">{describePattern(series, locale)}</p> : null}
            <Link href={path} className={`${TEXT_LINK} justify-self-start`}>
              {copy.events.allEvents}
            </Link>
          </div>
        ) : (
          <ViewLinks path={path} current={view} locale={locale} />
        )}
        {workspace.pausedAt ? null : (
          <Link href={PARTNER_ROUTES.newEvent} className={actionClassName("primary")}>
            {copy.events.add}
          </Link>
        )}
      </div>
      {series && series.leftOver.length > 0 ? (
        <section aria-labelledby="left-over-title" className="grid gap-2 rounded-lg bg-clay/10 px-4 py-4">
          <h3 id="left-over-title" className="text-lg font-semibold">
            {SERIES_COPY[locale].leftOver.title}
          </h3>
          <p className="max-w-prose text-base">{SERIES_COPY[locale].leftOver.body}</p>
          <ul className="grid gap-1">
            {series.leftOver.map(({ id, startsAt, capacity, spotsTaken }) => (
              <li key={id} className="flex flex-wrap items-center gap-x-4">
                <Link href={partnerEventPath(id)} className={`${TEXT_LINK} inline-flex min-h-11 items-center tabular-nums`}>
                  {formatShortDate(startsAt.toISOString(), locale)}, {formatTime(startsAt.toISOString(), locale)}
                </Link>
                <span className="text-base tabular-nums">{copy.spotsBooked(spotsTaken, capacity)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {series ? <ViewLinks path={path} current={view} seriesId={series.id} locale={locale} /> : null}
      {events.items.length === 0 ? (
        <EmptyList page={events.page} firstPage={listHref(path, chosen)} empty={copy.events.empty[day ? "day" : view]} locale={locale} />
      ) : (
        <>
          <ul className="divide-y divide-rule border-y border-rule">
            {events.items.map((event) => (
              <EventItem key={event.id} event={event} copy={copy} locale={locale} />
            ))}
          </ul>
          <Pager page={events} hrefFor={(page) => listHref(path, { ...chosen, page })} locale={locale} />
        </>
      )}
    </div>
  );
}
