import Link from "next/link";
import { ChevronDownIcon } from "@/app/(app)/_components/icons";
import { dayName } from "@/app/(partner)/partner/_components/day-label";
import type { Locale } from "@/lib/i18n/locales";
import { addDays, mondayOf, weekDays } from "@/lib/organizations/calendar";
import type { CalendarDay } from "@/lib/organizations/workspace-queries";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { partnerDayPath } from "@/lib/routes";

const MOST_DOTS = 3;
const FOCUS = "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink";
const STEP = `grid min-h-16 w-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-ink/6 hover:text-ink ${FOCUS}`;

type WeekStripProps = { day: string; today: string; days: ReadonlyMap<string, CalendarDay>; /** The pitch the calendar is narrowed to. */ spaceId: string | null; locale: Locale };

/** The week around the day on screen: each day opens, and its dots say how much is on. */
export function WeekStrip({ day: shown, today, days, spaceId, locale }: WeekStripProps) {
  const copy = PARTNER_WORKSPACE_COPY[locale].calendar;
  return (
    <nav aria-label={copy.week.name} className="-mx-3 flex max-w-2xl items-center md:mx-0">
      <Link href={partnerDayPath(addDays(shown, -7), spaceId)} aria-label={copy.week.previous} className={STEP}>
        <ChevronDownIcon className="size-5 rotate-90" />
      </Link>
      <ol className="grid min-w-0 flex-1 grid-cols-7">
        {weekDays(mondayOf(shown)).map((day, index) => {
          const total = days.get(day)?.total ?? 0;
          const isShown = day === shown;
          return (
            <li key={day}>
              <Link
                href={partnerDayPath(day, spaceId)}
                aria-current={isShown ? "page" : undefined}
                aria-label={`${dayName(day, locale)}, ${copy.onDay(total)}`}
                className={`grid min-h-16 justify-items-center gap-0.5 rounded-xl py-1.5 ${FOCUS} ${isShown ? "bg-ink text-paper" : "hover:bg-ink/6"}`}
              >
                <span className={`max-w-full truncate text-sm ${isShown ? "" : "text-muted"}`}>{copy.weekdays[index]}</span>
                <span className={`text-lg leading-tight font-semibold tabular-nums ${day === today && !isShown ? "underline decoration-2 underline-offset-4" : ""}`}>{Number(day.slice(8))}</span>
                <span className="flex h-1.5 gap-0.5">
                  {Array.from({ length: Math.min(total, MOST_DOTS) }, (_, dot) => (
                    <span key={dot} className={`size-1.5 rounded-full ${isShown ? "bg-paper" : "bg-chart"}`} />
                  ))}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
      <Link href={partnerDayPath(addDays(shown, 7), spaceId)} aria-label={copy.week.next} className={STEP}>
        <ChevronDownIcon className="size-5 -rotate-90" />
      </Link>
    </nav>
  );
}
