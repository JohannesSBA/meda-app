import Link from "next/link";
import { formatEthiopianDay, formatShortDate } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { partnerDayPath } from "@/lib/routes";

/** "Wed, Dec 23" for a day such as "2026-12-23". */
export function dayName(day: string, locale: Locale): string {
  return formatShortDate(`${day}T09:00:00Z`, locale);
}

/** The classes that turn the written-out day into a number, from the width where each calendar becomes a grid. */
const IN_GRID = {
  month: { link: "md:min-h-0", label: "md:items-center md:gap-x-1.5 md:text-sm", words: "md:sr-only", number: "md:grid", ethiopian: "md:text-xs" },
  week: { link: "lg:min-h-0", label: "lg:items-center lg:gap-x-1.5 lg:text-sm", words: "lg:sr-only", number: "lg:grid", ethiopian: "lg:text-xs" },
} as const;

type DayLabelProps = { day: string; calendar: keyof typeof IN_GRID; isToday: boolean; isOutside?: boolean; /** The pitch the calendar is narrowed to. */ spaceId: string | null; locale: Locale };

/** A day in the calendar with its Ethiopian date: written out in a list of days, a number in a grid. Opens that day (MED-61). */
export function DayLabel({ day, calendar, isToday, isOutside = false, spaceId, locale }: DayLabelProps) {
  const grid = IN_GRID[calendar];
  return (
    <Link href={partnerDayPath(day, spaceId)} prefetch={false} className={`grid min-h-11 content-center justify-self-start rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-ink ${grid.link}`}>
      <time dateTime={day} aria-current={isToday ? "date" : undefined} className={`flex flex-wrap items-baseline gap-x-2 text-base font-semibold ${grid.label}`}>
        <span className={grid.words}>{dayName(day, locale)}</span>
        <span aria-hidden="true" className={`hidden size-7 place-items-center rounded-full tabular-nums ${grid.number} ${isToday ? "bg-ink text-paper" : isOutside ? "font-normal text-muted" : ""}`}>
          {Number(day.slice(8))}
        </span>
        <span className={`text-sm font-normal text-muted ${grid.ethiopian}`}>{formatEthiopianDay(day, locale)}</span>
        {isToday ? <span className={`text-sm text-clay ${grid.words}`}>{PARTNER_WORKSPACE_COPY[locale].calendar.todayMark}</span> : null}
      </time>
    </Link>
  );
}
