import Link from "next/link";
import type { CSSProperties } from "react";
import { DayLabel } from "@/app/(partner)/partner/_components/day-label";
import { MoreEvents } from "@/app/(partner)/partner/_components/more-events";
import { formatHour, formatTimeRange } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";
import { hoursShown, placeDay, type PlacedEvent } from "@/lib/organizations/week-grid";
import type { CalendarDay, WorkspaceEvent } from "@/lib/organizations/workspace-queries";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { eventName } from "@/lib/pitch-booking-copy";
import { partnerEventPath } from "@/lib/routes";

type Hours = ReturnType<typeof hoursShown>;

/** Where a box goes on a computer. Phones ignore it and list the events. */
function boxStyle({ from, to, lane, lanes }: PlacedEvent<WorkspaceEvent>, hours: Hours): CSSProperties {
  return {
    "--top": `calc(${from - hours.from * 60} * var(--minute))`,
    "--height": `calc(${to - from} * var(--minute) - 2px)`,
    "--left": `${(lane / lanes) * 100}%`,
    "--width": `calc(${100 / lanes}% - 2px)`,
  } as CSSProperties;
}

function EventBox({ box, hours, locale }: { box: PlacedEvent<WorkspaceEvent>; hours: Hours; locale: Locale }) {
  const { event } = box;
  const minutes = box.to - box.from;
  // Half an hour is one line tall, which goes to the title. Screen readers still get the rest.
  const detail = minutes < 45 ? "lg:sr-only" : "lg:truncate";
  return (
    <li style={boxStyle(box, hours)} className="lg:absolute lg:top-(--top) lg:left-(--left) lg:h-(--height) lg:w-(--width)">
      <Link
        href={partnerEventPath(event.id)}
        title={eventName(event, locale)}
        className="grid grid-cols-[5.5rem_1fr] gap-x-3 rounded-md bg-pitch/10 px-3 py-2 hover:bg-pitch/20 focus-visible:outline-2 focus-visible:outline-ink lg:flex lg:h-full lg:flex-col lg:overflow-hidden lg:bg-[color-mix(in_oklab,var(--pitch)_16%,var(--paper))] lg:px-1.5 lg:py-1 lg:text-xs lg:hover:bg-[color-mix(in_oklab,var(--pitch)_28%,var(--paper))]"
      >
        <span className={`row-span-2 tabular-nums lg:order-2 ${detail}`}>{formatTimeRange(event.startsAt.toISOString(), event.durationMinutes, locale)}</span>
        <span className={`line-clamp-2 min-w-0 shrink-0 font-semibold break-words lg:order-1 ${minutes <= 60 ? "lg:line-clamp-1 lg:break-all" : ""}`}>{eventName(event, locale)}</span>
        <span className={`col-start-2 text-sm text-muted tabular-nums lg:order-3 lg:text-xs lg:text-ink ${detail}`}>
          {[event.spaceName, event.isRental ? null : PARTNER_WORKSPACE_COPY[locale].spotsBooked(event.spotsTaken, event.capacity)].filter(Boolean).join(" · ")}
        </span>
      </Link>
    </li>
  );
}

type WeekGridProps = { weekDays: string[]; days: ReadonlyMap<string, CalendarDay>; today: string; spaceId: string | null; locale: Locale };

/** A week as a grid of days and hours, or on phones and tablets a list of its days. */
export function WeekGrid({ weekDays, days, today, spaceId, locale }: WeekGridProps) {
  const copy = PARTNER_WORKSPACE_COPY[locale].calendar;
  const week = weekDays.map((day) => ({ day, entry: days.get(day), boxes: placeDay(days.get(day)?.events ?? []) }));
  const hours = hoursShown(week.flatMap(({ boxes }) => boxes));
  const rows = Array.from({ length: hours.to - hours.from }, (_, index) => hours.from + index);
  const height = { "--day": `calc(${rows.length * 60} * var(--minute))` } as CSSProperties;
  return (
    <div style={height} className="[--hour:4rem] [--minute:calc(var(--hour)/60)] lg:grid lg:grid-cols-[3.5rem_minmax(0,1fr)]">
      <div aria-hidden="true" className="hidden pt-[calc(4rem+1px)] text-xs text-muted tabular-nums lg:block">
        {rows.map((hour) => (
          <span key={hour} className="block h-(--hour) pr-2 text-right">
            <span className="relative -top-2">{formatHour(hour, locale)}</span>
          </span>
        ))}
      </div>
      <ol className="grid grid-cols-1 lg:grid-cols-[repeat(7,minmax(0,1fr))] lg:border-l lg:border-rule">
        {week.map(({ day, entry, boxes }, index) => (
          <li key={day} className="grid content-start gap-2 border-b border-rule py-4 lg:gap-0 lg:border-r lg:py-0">
            <div className="lg:grid lg:h-16 lg:content-center lg:px-2">
              <span aria-hidden="true" className="hidden text-xs font-semibold text-muted lg:block">
                {copy.weekdays[index]}
              </span>
              <DayLabel day={day} calendar="week" isToday={day === today} spaceId={spaceId} locale={locale} />
            </div>
            {entry ? null : <p className="text-base text-muted lg:sr-only">{copy.freeDay}</p>}
            <ul className="grid gap-2 lg:relative lg:block lg:h-(--day) lg:border-t lg:border-rule lg:bg-[repeating-linear-gradient(to_bottom,transparent_0_calc(var(--hour)-1px),var(--rule)_calc(var(--hour)-1px)_var(--hour))]">
              {boxes.map((box) => (
                <EventBox key={box.event.id} box={box} hours={hours} locale={locale} />
              ))}
            </ul>
            {entry ? <MoreEvents day={day} entry={entry} spaceId={spaceId} locale={locale} /> : null}
          </li>
        ))}
      </ol>
    </div>
  );
}
