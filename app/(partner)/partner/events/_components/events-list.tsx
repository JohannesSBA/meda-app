import Link from "next/link";
import { EventFilters } from "@/app/(partner)/partner/events/_components/event-filters";
import { DayGroups } from "@/app/(partner)/partner/_components/day-groups";
import { FirstThingBlock } from "@/app/(partner)/partner/_components/first-thing-block";
import { EmptyList, PeriodLinks } from "@/app/(partner)/partner/_components/lists";
import { ActionDock } from "@/components/ui/action-dock";
import { actionClassName } from "@/components/ui/action-styles";
import { LONE_LINK, TEXT_LINK } from "@/components/ui/link-styles";
import { ListRow } from "@/components/ui/list-row";
import { Pager } from "@/components/ui/pager";
import { EVENT_FORM_COPY } from "@/lib/event-form-copy";
import { formatDay, formatEtb, formatShortDate, formatTime } from "@/lib/format";
import { loadFirstThing } from "@/lib/organizations/first-thing-service";
import { getLocale } from "@/lib/i18n/server";
import type { Locale } from "@/lib/i18n/locales";
import { eventsHref, hasChoices, hasDates, parseEventsFilter } from "@/lib/organizations/event-filter";
import { may } from "@/lib/organizations/rules";
import { loadFilterChoices, loadWorkspaceEvents, loadWorkspaceSeries, requireWorkspace } from "@/lib/organizations/workspace";
import type { ListedEvent } from "@/lib/organizations/workspace-queries";
import { parsePage } from "@/lib/pagination";
import { PARTNER_EVENTS_COPY } from "@/lib/partner-events-copy";
import { PARTNER_SPACES_COPY } from "@/lib/partner-spaces-copy";
import { eventStatusText, PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { slotName } from "@/lib/pitch-booking-copy";
import { isPublicSideOpen } from "@/lib/public-side";
import { PARTNER_ROUTES, partnerEventPath } from "@/lib/routes";
import { describePattern, SERIES_COPY } from "@/lib/series-copy";
import { addisAbabaDate } from "@/lib/time";

/** Where it is and what it costs, or once people came, how it went. */
function eventFacts(event: ListedEvent, { showsMoney, showsVisibility, locale }: { showsMoney: boolean; showsVisibility: boolean; locale: Locale }): string {
  const words = PARTNER_EVENTS_COPY[locale];
  const wentHow = [event.arrived > 0 ? words.arrived(event.arrived) : null, showsMoney && event.collectedSantim > 0 ? words.collected(formatEtb(event.collectedSantim, locale)) : null].filter((fact) => fact !== null);
  return [
    event.spaceName ?? event.venue,
    ...(wentHow.length > 0 ? wentHow : [formatEtb(event.priceSantim, locale)]),
    showsVisibility ? EVENT_FORM_COPY[locale].visibility.options[event.visibility].label : null,
    event.seriesId ? SERIES_COPY[locale].mark : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

function EventItem({ event, showsMoney, showsVisibility, locale }: { event: ListedEvent; showsMoney: boolean; showsVisibility: boolean; locale: Locale }) {
  const status = eventStatusText(event, locale);
  const { cancelled } = PARTNER_WORKSPACE_COPY[locale].eventStatus;
  return (
    <ListRow
      lead={formatTime(event.startsAt.toISOString(), locale)}
      title={event.title}
      href={partnerEventPath(event.id)}
      detail={
        <>
          <span className="block">{eventFacts(event, { showsMoney, showsVisibility, locale })}</span>
          {status && !event.cancelledAt ? <span className="block font-semibold text-clay">{status}</span> : null}
          {event.note ? <span className="line-clamp-1 text-ink">{event.note}</span> : null}
        </>
      }
      value={event.cancelledAt ? <span className="font-normal text-muted">{cancelled}</span> : PARTNER_WORKSPACE_COPY[locale].spotsTaken(event.spotsTaken, event.capacity)}
    />
  );
}

/** The partner's events: upcoming or past ones, or those that match a search and filters (MED-57), such as one series' dates (MED-53). */
export async function EventsList({ searchParams }: Pick<PageProps<"/partner/events">, "searchParams">) {
  const [params, workspace, locale, isPublicOpen] = await Promise.all([searchParams, requireWorkspace("takeBookings"), getLocale(), isPublicSideOpen()]);
  const copy = PARTNER_WORKSPACE_COPY[locale];
  const words = PARTNER_EVENTS_COPY[locale];
  const pitchWords = PARTNER_SPACES_COPY[locale].blocked;
  const { organizationId } = workspace;
  const path = PARTNER_ROUTES.events;
  const filter = parseEventsFilter(params);
  const { view, seriesId } = filter;
  const now = new Date();
  const [events, choices, series] = await Promise.all([
    loadWorkspaceEvents({ organizationId, filter, page: parsePage(params.page), now }),
    loadFilterChoices(organizationId),
    seriesId ? loadWorkspaceSeries({ organizationId, seriesId, now }) : null,
  ]);
  const first = events.items.length === 0 ? await loadFirstThing(workspace, "events") : null;
  if (first) return <FirstThingBlock first={first} locale={locale} />;
  const isNarrowed = filter.query !== "" || hasChoices(filter);
  // A series without past dates is just a list with nothing in it yet; there is no search to change.
  const empty = filter.query !== "" || hasChoices({ ...filter, seriesId: null }) ? words.noMatch : copy.events.empty[view];
  const oneDay = filter.from !== null && filter.from === filter.to ? filter.from : null;
  const heading = series?.title ?? (oneDay ? copy.events.onDay(formatDay(oneDay, locale)) : null);

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Dates reach both ways from today, so with them there is nothing to switch. */}
        {hasDates(filter) ? null : <PeriodLinks current={view} hrefFor={(other) => eventsHref(path, { ...filter, view: other })} locale={locale} />}
        {workspace.pausedAt || !may(workspace, "runEvents") ? null : (
          <ActionDock>
            <Link href={PARTNER_ROUTES.newEvent} className={actionClassName("primary")}>
              {copy.events.add}
            </Link>
          </ActionDock>
        )}
      </div>
      <EventFilters key={eventsHref(path, filter)} filter={filter} choices={choices} locale={locale} />
      {isNarrowed ? (
        <Link href={path} className={LONE_LINK}>
          {words.clear}
        </Link>
      ) : null}
      {heading ? (
        <div className="grid gap-1">
          <h2 className="text-xl font-semibold">{heading}</h2>
          {series ? <p className="text-base text-muted">{describePattern(series, locale)}</p> : null}
        </div>
      ) : null}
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
      {series && series.blocked.length > 0 ? (
        <section aria-labelledby="blocked-title" className="grid gap-2 rounded-lg bg-clay/10 px-4 py-4">
          <h3 id="blocked-title" className="text-lg font-semibold">
            {pitchWords.title}
          </h3>
          <p className="max-w-prose text-base">{pitchWords.body}</p>
          <ul className="grid gap-1">
            {series.blocked.map(({ slot, with: other }) => (
              <li key={slot.startsAt.toISOString()} className="text-base tabular-nums">
                {formatShortDate(slot.startsAt.toISOString(), locale)}, {formatTime(slot.startsAt.toISOString(), locale)}: {pitchWords.by(slotName(other, locale))}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {events.items.length === 0 ? (
        <EmptyList page={events.page} firstPage={eventsHref(path, filter)} empty={empty} locale={locale} />
      ) : (
        <>
          <DayGroups
            items={events.items}
            dayOf={({ startsAt }) => addisAbabaDate(startsAt)}
            row={(event) => <EventItem event={event} showsMoney={may(workspace, "seeReports")} showsVisibility={isPublicOpen} locale={locale} />}
            heading={heading ? "h3" : "h2"}
            now={now}
            locale={locale}
          />
          <Pager page={events} hrefFor={(page) => eventsHref(path, { ...filter, page })} locale={locale} />
          <div className="grid gap-1">
            {/* Not a Link: Next would load the file ahead of time. */}
            <a href={eventsHref(PARTNER_ROUTES.exportEvents, filter)} download className={`${TEXT_LINK} inline-flex min-h-11 items-center justify-self-start text-base`}>
              {words.export}
            </a>
            <p className="text-sm text-muted">{words.exportHint}</p>
          </div>
        </>
      )}
    </div>
  );
}
