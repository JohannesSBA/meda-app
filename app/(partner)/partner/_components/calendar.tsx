import Link from "next/link";
import { ChevronDownIcon } from "@/app/(app)/_components/icons";
import { MonthGrid } from "@/app/(partner)/partner/_components/month-grid";
import { WeekGrid } from "@/app/(partner)/partner/_components/week-grid";
import { TEXT_LINK } from "@/app/auth/_components/field-styles";
import { actionClassName } from "@/components/ui/action-styles";
import { ViewLinks } from "@/components/ui/view-links";
import { formatDayRange, formatEthiopianMonths, formatMonthYear } from "@/lib/format";
import { getLocale } from "@/lib/i18n/server";
import type { Locale } from "@/lib/i18n/locales";
import { addDays, addMonths, mondayOf, monthOfWeek, parseSpan, weekOfMonth, type CalendarSpan } from "@/lib/organizations/calendar";
import { loadCalendar, requireWorkspace } from "@/lib/organizations/workspace";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { PARTNER_ROUTES } from "@/lib/routes";
import { addisAbabaDate } from "@/lib/time";

const STEP = "grid size-11 place-items-center rounded-lg hover:bg-ink/6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

const monthHref = (month: string) => `${PARTNER_ROUTES.calendar}?month=${month}`;
const weekHref = (monday: string) => `${PARTNER_ROUTES.calendar}?week=${monday}`;

/** What the toolbar says and links to for the month or week on screen. */
function describeSpan(span: CalendarSpan, today: string, locale: Locale) {
  if ("monday" in span) {
    const { monday } = span;
    const sunday = addDays(monday, 6);
    return {
      kind: "week" as const,
      title: formatDayRange(monday, sunday, locale),
      ethiopian: formatEthiopianMonths(monday, sunday, locale),
      previous: weekHref(addDays(monday, -7)),
      next: weekHref(addDays(monday, 7)),
      now: monday === mondayOf(today) ? null : weekHref(mondayOf(today)),
      month: monthHref(monthOfWeek(monday)),
      week: weekHref(monday),
    };
  }
  const { month } = span;
  return {
    kind: "month" as const,
    title: formatMonthYear(`${month}-01T09:00:00Z`, locale),
    ethiopian: formatEthiopianMonths(`${month}-01`, addDays(`${addMonths(month, 1)}-01`, -1), locale),
    previous: monthHref(addMonths(month, -1)),
    next: monthHref(addMonths(month, 1)),
    now: today.startsWith(month) ? null : PARTNER_ROUTES.calendar,
    month: monthHref(month),
    week: weekHref(weekOfMonth(month, today)),
  };
}

/** A month or a week of the partner's events. */
export async function Calendar({ searchParams }: { searchParams: PageProps<"/partner">["searchParams"] }) {
  const [params, workspace, locale] = await Promise.all([searchParams, requireWorkspace(), getLocale()]);
  const copy = PARTNER_WORKSPACE_COPY[locale];
  const now = new Date();
  const today = addisAbabaDate(now);
  const span = parseSpan(params, now);
  const { weeks, days } = await loadCalendar({ organizationId: workspace.organizationId, span, now });
  const shown = describeSpan(span, today, locale);
  const words = copy.calendar[shown.kind];
  const isEmpty = ![...days.keys()].some((day) => "monday" in span || day.startsWith(span.month));

  return (
    <section aria-labelledby="calendar-span" className="grid gap-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="flex items-center gap-1">
          <Link href={shown.previous} aria-label={words.previous} className={`${STEP} -ml-2.5`}>
            <ChevronDownIcon className="size-6 rotate-90" />
          </Link>
          <div className="text-center sm:min-w-48">
            <h2 id="calendar-span" className="text-xl font-semibold">
              {shown.title}
            </h2>
            <p className="text-sm text-muted">{shown.ethiopian}</p>
          </div>
          <Link href={shown.next} aria-label={words.next} className={STEP}>
            <ChevronDownIcon className="size-6 -rotate-90" />
          </Link>
        </div>
        {shown.now ? (
          <Link href={shown.now} className={TEXT_LINK}>
            {words.today}
          </Link>
        ) : null}
        <div className="flex flex-wrap items-center gap-3 sm:ml-auto">
          <ViewLinks
            label={copy.calendar.show}
            links={(["month", "week"] as const).map((kind) => ({ href: shown[kind], text: copy.calendar[kind].name, isCurrent: kind === shown.kind }))}
          />
          {workspace.pausedAt ? null : (
            <Link href={PARTNER_ROUTES.newEvent} className={actionClassName("primary")}>
              {copy.events.add}
            </Link>
          )}
        </div>
      </div>
      {isEmpty ? <p className="text-lg text-muted">{words.empty}</p> : null}
      {"monday" in span ? (
        <WeekGrid weekDays={weeks[0]} days={days} today={today} locale={locale} />
      ) : (
        <MonthGrid month={span.month} weeks={weeks} days={days} today={today} locale={locale} />
      )}
    </section>
  );
}
