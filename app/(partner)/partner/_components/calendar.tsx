import Link from "next/link";
import { ChevronDownIcon } from "@/app/(app)/_components/icons";
import { listHref } from "@/app/(partner)/partner/_components/lists";
import { TEXT_LINK } from "@/app/auth/_components/field-styles";
import { actionClassName } from "@/components/ui/action-styles";
import { formatMonthYear, formatShortDate, formatTime } from "@/lib/format";
import { getLocale } from "@/lib/i18n/server";
import type { Locale } from "@/lib/i18n/locales";
import { addMonths, dayStart, parseMonth } from "@/lib/organizations/calendar";
import { loadCalendar, requireWorkspace } from "@/lib/organizations/workspace";
import type { CalendarDay } from "@/lib/organizations/workspace-queries";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { PARTNER_ROUTES, partnerEventPath } from "@/lib/routes";
import { addisAbabaDate } from "@/lib/time";

const STEP = "grid size-11 place-items-center rounded-lg hover:bg-ink/6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

function monthHref(month: string): string {
  return `${PARTNER_ROUTES.calendar}?month=${month}`;
}

type DayProps = { day: string; month: string; today: string; entry: CalendarDay | undefined; locale: Locale };

/** One day: a box in the month's grid, or on phones a heading with its events. Days without any are left out there. */
function Day({ day, month, today, entry, locale }: DayProps) {
  const copy = PARTNER_WORKSPACE_COPY[locale].calendar;
  const isOutside = !day.startsWith(month);
  const isToday = day === today;
  const name = formatShortDate(`${day}T09:00:00Z`, locale);
  const hiddenCount = entry ? entry.total - entry.events.length : 0;
  return (
    <li
      className={`${entry && !isOutside ? "grid" : "hidden"} content-start gap-2 border-b border-rule py-4 md:grid md:min-h-32 md:gap-1 md:border-r md:p-2 ${isOutside ? "md:bg-ink/3" : ""}`}
    >
      <time dateTime={day} aria-current={isToday ? "date" : undefined} className="flex items-baseline gap-2 text-base font-semibold md:text-sm">
        <span className="md:sr-only">{name}</span>
        <span aria-hidden="true" className={`hidden tabular-nums md:grid md:size-7 md:place-items-center md:rounded-full ${isToday ? "bg-ink text-paper" : isOutside ? "font-normal text-muted" : ""}`}>
          {Number(day.slice(8))}
        </span>
        {isToday ? <span className="text-sm text-clay md:sr-only">{copy.todayMark}</span> : null}
      </time>
      {entry ? (
        <ul className="grid gap-2 md:gap-1">
          {entry.events.map((event) => (
            <li key={event.id}>
              <Link
                href={partnerEventPath(event.id)}
                className="grid grid-cols-[5.5rem_1fr] gap-x-3 rounded-md bg-pitch/10 px-3 py-2 hover:bg-pitch/20 focus-visible:outline-2 focus-visible:outline-ink md:grid-cols-1 md:px-2 md:py-1 md:text-sm"
              >
                <span className="tabular-nums md:text-xs">{formatTime(event.startsAt.toISOString(), locale)}</span>
                <span className="line-clamp-2 min-w-0 font-semibold break-words">{event.title}</span>
                <span className="col-start-2 text-sm text-muted tabular-nums md:col-start-1 md:text-xs">{PARTNER_WORKSPACE_COPY[locale].spotsBooked(event.spotsTaken, event.capacity)}</span>
              </Link>
            </li>
          ))}
          {hiddenCount > 0 ? (
            <li>
              <Link href={listHref(PARTNER_ROUTES.events, { day })} aria-label={copy.allOn(name)} className={`${TEXT_LINK} inline-flex min-h-11 items-center text-base md:min-h-8 md:px-2 md:text-sm`}>
                {copy.more(hiddenCount)}
              </Link>
            </li>
          ) : null}
        </ul>
      ) : null}
    </li>
  );
}

/** A month of the partner's events: a grid of weeks, or on phones the days that have something. */
export async function Calendar({ searchParams }: { searchParams: PageProps<"/partner">["searchParams"] }) {
  const [params, workspace, locale] = await Promise.all([searchParams, requireWorkspace(), getLocale()]);
  const copy = PARTNER_WORKSPACE_COPY[locale];
  const now = new Date();
  const today = addisAbabaDate(now);
  const month = parseMonth(params.month, now);
  const { weeks, days } = await loadCalendar({ organizationId: workspace.organizationId, month, now });
  const start = dayStart(`${month}-01`) ?? now;
  const isEmpty = ![...days.keys()].some((day) => day.startsWith(month));

  return (
    <section aria-labelledby="month" className="grid gap-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="flex items-center gap-1">
          <Link href={monthHref(addMonths(month, -1))} aria-label={copy.calendar.previous} className={`${STEP} -ml-2.5`}>
            <ChevronDownIcon className="size-6 rotate-90" />
          </Link>
          <h2 id="month" className="text-center sm:min-w-40 text-xl font-semibold">
            {formatMonthYear(start.toISOString(), locale)}
          </h2>
          <Link href={monthHref(addMonths(month, 1))} aria-label={copy.calendar.next} className={STEP}>
            <ChevronDownIcon className="size-6 -rotate-90" />
          </Link>
        </div>
        {today.startsWith(month) ? null : (
          <Link href={PARTNER_ROUTES.calendar} className={TEXT_LINK}>
            {copy.calendar.today}
          </Link>
        )}
        {workspace.pausedAt ? null : (
          <Link href={PARTNER_ROUTES.newEvent} className={actionClassName("primary", "sm:ml-auto")}>
            {copy.events.add}
          </Link>
        )}
      </div>
      {isEmpty ? <p className="text-lg text-muted">{copy.calendar.empty}</p> : null}
      <div>
        <div aria-hidden="true" className="hidden grid-cols-7 border border-rule md:grid">
          {copy.calendar.weekdays.map((weekday) => (
            <span key={weekday} className="px-2 py-2 text-sm font-semibold text-muted">
              {weekday}
            </span>
          ))}
        </div>
        <ol className="grid grid-cols-1 md:grid-cols-[repeat(7,minmax(0,1fr))] md:border-l md:border-rule">
          {weeks.flat().map((day) => (
            <Day key={day} day={day} month={month} today={today} entry={days.get(day)} locale={locale} />
          ))}
        </ol>
      </div>
    </section>
  );
}
