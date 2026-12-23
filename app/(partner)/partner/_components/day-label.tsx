import { formatEthiopianDay, formatShortDate } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";

/** "Wed, Dec 23" for a day such as "2026-12-23". */
export function dayName(day: string, locale: Locale): string {
  return formatShortDate(`${day}T09:00:00Z`, locale);
}

type DayLabelProps = { day: string; isToday: boolean; isOutside?: boolean; locale: Locale };

/** A day in the calendar with its Ethiopian date: written out in the phone's agenda, a number in the month's boxes. */
export function DayLabel({ day, isToday, isOutside = false, locale }: DayLabelProps) {
  return (
    <time dateTime={day} aria-current={isToday ? "date" : undefined} className="flex flex-wrap items-baseline gap-x-2 text-base font-semibold md:items-center md:gap-x-1.5 md:text-sm">
      <span className="md:sr-only">{dayName(day, locale)}</span>
      <span aria-hidden="true" className={`hidden tabular-nums md:grid md:size-7 md:place-items-center md:rounded-full ${isToday ? "bg-ink text-paper" : isOutside ? "font-normal text-muted" : ""}`}>
        {Number(day.slice(8))}
      </span>
      <span className="text-sm font-normal text-muted md:text-xs">{formatEthiopianDay(day, locale)}</span>
      {isToday ? <span className="text-sm text-clay md:sr-only">{PARTNER_WORKSPACE_COPY[locale].calendar.todayMark}</span> : null}
    </time>
  );
}
