import Link from "next/link";
import { DayLabel } from "@/app/(partner)/partner/_components/day-label";
import { MoreEvents } from "@/app/(partner)/partner/_components/more-events";
import { formatTime } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";
import type { CalendarDay } from "@/lib/organizations/workspace-queries";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { eventName } from "@/lib/pitch-booking-copy";
import { partnerEventPath } from "@/lib/routes";

type DayProps = { day: string; month: string; today: string; entry: CalendarDay | undefined; spaceId: string | null; locale: Locale };

/** One day: a box in the month's grid, or on phones a heading with its events. Days without any are left out there. */
function Day({ day, month, today, entry, spaceId, locale }: DayProps) {
  const isOutside = !day.startsWith(month);
  return (
    <li
      className={`${entry && !isOutside ? "grid" : "hidden"} content-start gap-2 border-b border-rule py-4 md:grid md:min-h-32 md:gap-1 md:border-r md:p-2 ${isOutside ? "md:bg-ink/3" : ""}`}
    >
      <DayLabel day={day} calendar="month" isToday={day === today} isOutside={isOutside} spaceId={spaceId} locale={locale} />
      {entry ? (
        <>
          <ul className="grid gap-2 md:gap-1">
            {entry.events.map((event) => (
              <li key={event.id}>
                <Link
                  href={partnerEventPath(event.id)}
                  className="grid grid-cols-[5.5rem_1fr] gap-x-3 rounded-md bg-pitch/10 px-3 py-2 hover:bg-pitch/20 focus-visible:outline-2 focus-visible:outline-ink md:grid-cols-1 md:px-2 md:py-1 md:text-sm"
                >
                  <span className="tabular-nums md:text-xs">{formatTime(event.startsAt.toISOString(), locale)}</span>
                  <span className="line-clamp-2 min-w-0 font-semibold break-words">{eventName(event, locale)}</span>
                  <span className="col-start-2 text-sm text-muted tabular-nums md:col-start-1 md:text-xs">{event.isRental ? event.spaceName : PARTNER_WORKSPACE_COPY[locale].spotsBooked(event.spotsTaken, event.capacity)}</span>
                </Link>
              </li>
            ))}
          </ul>
          <MoreEvents day={day} entry={entry} spaceId={spaceId} locale={locale} />
        </>
      ) : null}
    </li>
  );
}

type MonthGridProps = { month: string; weeks: string[][]; days: ReadonlyMap<string, CalendarDay>; today: string; spaceId: string | null; locale: Locale };

/** A month as a grid of weeks, or on phones the days that have something. */
export function MonthGrid({ month, weeks, days, today, spaceId, locale }: MonthGridProps) {
  return (
    <div>
      <div aria-hidden="true" className="hidden grid-cols-7 border border-rule md:grid">
        {PARTNER_WORKSPACE_COPY[locale].calendar.weekdays.map((weekday) => (
          <span key={weekday} className="px-2 py-2 text-sm font-semibold text-muted">
            {weekday}
          </span>
        ))}
      </div>
      <ol className="grid grid-cols-1 md:grid-cols-[repeat(7,minmax(0,1fr))] md:border-l md:border-rule">
        {weeks.flat().map((day) => (
          <Day key={day} day={day} month={month} today={today} entry={days.get(day)} spaceId={spaceId} locale={locale} />
        ))}
      </ol>
    </div>
  );
}
