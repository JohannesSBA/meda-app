import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { ChevronDownIcon } from "@/app/(app)/_components/icons";
import { ChoiceMenu } from "@/app/(partner)/partner/_components/choice-menu";
import { DayList } from "@/app/(partner)/partner/_components/day-list";
import { FirstThingBlock } from "@/app/(partner)/partner/_components/first-thing-block";
import { MonthGrid } from "@/app/(partner)/partner/_components/month-grid";
import { DayBoard } from "@/app/(partner)/partner/_components/day-board";
import { NextUp } from "@/app/(partner)/partner/_components/next-up";
import { WeekStrip } from "@/app/(partner)/partner/_components/week-strip";
import { WeekGrid } from "@/app/(partner)/partner/_components/week-grid";
import { ActionDock } from "@/components/ui/action-dock";
import { actionClassName } from "@/components/ui/action-styles";
import { LONE_LINK } from "@/components/ui/link-styles";
import { ViewLinks } from "@/components/ui/view-links";
import { formatDayRange, formatEthiopianDay, formatEthiopianMonths, formatMonthYear, formatNamedDay } from "@/lib/format";
import { getLocale } from "@/lib/i18n/server";
import type { Locale } from "@/lib/i18n/locales";
import { addDays, addMonths, mondayOf, monthOfWeek, parseSpan, weekOfMonth, type CalendarSpan } from "@/lib/organizations/calendar";
import { parsePitch } from "@/lib/organizations/event-filter";
import type { FirstThing } from "@/lib/organizations/first-thing";
import { loadFirstThing } from "@/lib/organizations/first-thing-service";
import { may } from "@/lib/organizations/rules";
import { loadCalendar, loadDayBoard, loadNextUp, loadSpaces, requireWorkspace } from "@/lib/organizations/workspace";
import { PARTNER_SPACES_COPY } from "@/lib/partner-spaces-copy";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { PITCH_BOOKING_COPY } from "@/lib/pitch-booking-copy";
import { bookPitchPath, PARTNER_ROUTES } from "@/lib/routes";
import { addisAbabaDate } from "@/lib/time";

const STEP = "grid size-11 place-items-center rounded-lg hover:bg-ink/6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

/** The calendar's address for a month, a week or a day, or today when neither is given, on one pitch or all of them. */
function calendarHref(shown: { month?: string; week?: string; day?: string }, spaceId: string | null): string {
  const params = new URLSearchParams({ ...shown, ...(spaceId ? { pitch: spaceId } : {}) });
  return params.size > 0 ? `${PARTNER_ROUTES.calendar}?${params}` : PARTNER_ROUTES.calendar;
}

/** What the toolbar says and links to for the month, week or day on screen. */
function describeSpan(span: CalendarSpan, { today, spaceId, locale }: { today: string; spaceId: string | null; locale: Locale }) {
  const monthHref = (month: string) => calendarHref({ month }, spaceId);
  const weekHref = (week: string) => calendarHref({ week }, spaceId);
  const dayHref = (day: string) => calendarHref({ day }, spaceId);
  if ("day" in span) {
    const { day } = span;
    return {
      kind: "day" as const,
      title: formatNamedDay(day, locale),
      ethiopian: formatEthiopianDay(day, locale),
      previous: dayHref(addDays(day, -1)),
      next: dayHref(addDays(day, 1)),
      now: day === today ? null : calendarHref({}, spaceId),
      month: monthHref(day.slice(0, 7)),
      week: weekHref(mondayOf(day)),
      day: dayHref(day),
    };
  }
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
      day: dayHref(monday === mondayOf(today) ? today : monday),
    };
  }
  const { month } = span;
  return {
    kind: "month" as const,
    title: formatMonthYear(`${month}-01T09:00:00Z`, locale),
    ethiopian: formatEthiopianMonths(`${month}-01`, addDays(`${addMonths(month, 1)}-01`, -1), locale),
    previous: monthHref(addMonths(month, -1)),
    next: monthHref(addMonths(month, 1)),
    now: today.startsWith(month) ? null : monthHref(today.slice(0, 7)),
    month: monthHref(month),
    week: weekHref(weekOfMonth(month, today)),
    day: dayHref(today.startsWith(month) ? today : `${month}-01`),
  };
}

type Span = Exclude<CalendarSpan, { day: string }>;
type Grid = Awaited<ReturnType<typeof loadCalendar>>;

/** A month's grid also has the days beside it, which don't count. */
function isEmpty(span: Span, days: Grid["days"]): boolean {
  return ![...days.keys()].some((day) => "monday" in span || day.startsWith(span.month));
}

type SpanGridProps = Grid & { first: FirstThing | null; span: Span; today: string; spaceId: string | null; locale: Locale };

/** The month or week itself: a grid, or on phones a list of days. */
function SpanGrid({ first, span, weeks, days, today, spaceId, locale }: SpanGridProps) {
  const isWeek = "monday" in span;
  return (
    <>
      {first ? <FirstThingBlock first={first} locale={locale} /> : isEmpty(span, days) ? <p className="text-lg text-muted">{PARTNER_WORKSPACE_COPY[locale].calendar[isWeek ? "week" : "month"].empty}</p> : null}
      {isWeek ? (
        <WeekGrid weekDays={weeks[0]} days={days} today={today} spaceId={spaceId} locale={locale} />
      ) : (
        <MonthGrid month={span.month} weeks={weeks} days={days} today={today} spaceId={spaceId} locale={locale} />
      )}
    </>
  );
}

type CalendarProps = {
  searchParams: PageProps<"/partner">["searchParams"];
  /** What the owner still has to do. Shown today only, below what is on. */
  notice?: ReactNode;
};

/** What the partner has on: today, or the day, week or month asked for. */
export async function Calendar({ searchParams, notice }: CalendarProps) {
  const [params, workspace, locale] = await Promise.all([searchParams, requireWorkspace(), getLocale()]);
  // The accountant works from the reports (MED-64), and this is the page every link to the workspace opens.
  if (!may(workspace, "takeBookings")) redirect(PARTNER_ROUTES.reports);
  const copy = PARTNER_WORKSPACE_COPY[locale];
  const now = new Date();
  const today = addisAbabaDate(now);
  const span = parseSpan(params, now);
  const spaceId = parsePitch(params);
  const { organizationId } = workspace;
  const day = "day" in span ? span.day : null;
  const isToday = day === today;
  const [spaces, board, grid, next] = await Promise.all([
    loadSpaces(organizationId),
    day ? loadDayBoard({ organizationId, spaceId, day, now }) : null,
    loadCalendar({ organizationId, spaceId, span: "day" in span ? { monday: mondayOf(span.day) } : span, now }),
    isToday ? loadNextUp({ organizationId, spaceId, now }) : null,
  ]);
  const isQuiet = board ? isToday && !next && board.events.length === 0 : !("day" in span) && isEmpty(span, grid.days);
  const first = isQuiet ? await loadFirstThing(workspace, "calendar") : null;
  const shown = describeSpan(span, { today, spaceId, locale });
  const pitch = PARTNER_SPACES_COPY[locale].filter;
  // A retired pitch shows only while it is the one picked, from an older link.
  const offered = spaces.filter((space) => !space.retiredAt || space.id === spaceId);
  const words = copy.calendar[shown.kind];
  const shownSpan = "day" in span ? { day: span.day } : "monday" in span ? { week: span.monday } : { month: span.month };
  const canBook = !workspace.pausedAt && spaces.some((space) => !space.retiredAt);
  // The first thing to do has its own button below.
  const showsBook = canBook && !first;
  const showsAdd = !workspace.pausedAt && may(workspace, "runEvents") && first?.start !== "add-event";
  const kinds = { label: copy.calendar.show, links: (["day", "week", "month"] as const).map((kind) => ({ href: shown[kind], text: copy.calendar[kind].name, isCurrent: kind === shown.kind })) };
  const pitches = { label: pitch.label, links: [{ id: null, name: pitch.all }, ...offered].map(({ id, name }) => ({ href: calendarHref(shownSpan, id), text: name, isCurrent: id === spaceId })) };
  const hasPitches = offered.length > 0;

  return (
    <div className="grid gap-5 md:gap-6">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div className="flex min-w-0 flex-1 items-start justify-between gap-3">
          <div className="grid min-w-0 gap-1.5">
            <h1 className="font-title text-4xl break-words md:text-5xl">
              <span className="sr-only">{copy.calendar.title}: </span>
              {shown.title}
            </h1>
            <p className="text-base text-muted">
              {shown.ethiopian}
              {board ? ` · ${copy.calendar.onDay(board.events.length)}` : null}
            </p>
          </div>
          <div className="shrink-0 md:hidden">
            <ChoiceMenu label={copy.calendar.show} groups={hasPitches ? [kinds, pitches] : [kinds]} />
          </div>
        </div>
        {showsBook || showsAdd ? (
          <ActionDock>
            {showsBook ? (
              <Link href={bookPitchPath({ spaceId, day: day && day >= today ? day : undefined })} className={actionClassName("primary")}>
                {PITCH_BOOKING_COPY[locale].book}
              </Link>
            ) : null}
            {showsAdd ? (
              <Link href={PARTNER_ROUTES.newEvent} className={actionClassName(showsBook || first?.start ? "quiet" : "primary")}>
                {copy.events.add}
              </Link>
            ) : null}
          </ActionDock>
        ) : null}
      </div>
      <div className="hidden flex-wrap gap-3 md:flex">
        <ViewLinks {...kinds} />
        {hasPitches ? <ViewLinks {...pitches} /> : null}
      </div>
      {day ? <WeekStrip day={day} today={today} days={grid.days} spaceId={spaceId} locale={locale} /> : null}
      {!day || shown.now ? (
        <div className="flex items-center gap-1">
          {day ? null : (
            <>
              <Link href={shown.previous} aria-label={words.previous} className={`${STEP} -ml-2.5`}>
                <ChevronDownIcon className="size-6 rotate-90" />
              </Link>
              <Link href={shown.next} aria-label={words.next} className={STEP}>
                <ChevronDownIcon className="size-6 -rotate-90" />
              </Link>
            </>
          )}
          {shown.now ? (
            <Link href={shown.now} className={LONE_LINK}>
              {words.today}
            </Link>
          ) : null}
        </div>
      ) : null}
      {next ? <NextUp event={next} now={now} locale={locale} /> : null}
      {day && first ? <FirstThingBlock first={first} locale={locale} /> : null}
      {day && board ? (
        <>
          <DayList events={board.events} nextId={next?.id ?? null} now={isToday ? now : null} locale={locale} />
          {isToday ? notice : null}
          <DayBoard board={board} day={day} canAddPitches={may(workspace, "manageVenue")} canBook={canBook} locale={locale} />
        </>
      ) : null}
      {"day" in span ? null : <SpanGrid first={first} span={span} {...grid} today={today} spaceId={spaceId} locale={locale} />}
    </div>
  );
}
