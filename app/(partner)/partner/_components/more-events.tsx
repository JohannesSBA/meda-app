import Link from "next/link";
import { dayName } from "@/app/(partner)/partner/_components/day-label";
import { TEXT_LINK } from "@/app/auth/_components/field-styles";
import type { Locale } from "@/lib/i18n/locales";
import { eventsHref } from "@/lib/organizations/event-filter";
import type { CalendarDay } from "@/lib/organizations/workspace-queries";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { PARTNER_ROUTES } from "@/lib/routes";

/** The way to a busy day's events that don't fit in the calendar, or nothing when they all do. */
export function MoreEvents({ day, entry, spaceId, locale }: { day: string; entry: CalendarDay; /** The pitch the calendar is narrowed to. */ spaceId: string | null; locale: Locale }) {
  const copy = PARTNER_WORKSPACE_COPY[locale].calendar;
  const hiddenCount = entry.total - entry.events.length;
  if (hiddenCount <= 0) return null;
  return (
    <Link
      href={eventsHref(PARTNER_ROUTES.events, { from: day, to: day, spaceId })}
      aria-label={copy.allOn(dayName(day, locale))}
      className={`${TEXT_LINK} inline-flex min-h-11 items-center justify-self-start text-base md:min-h-8 md:px-2 md:text-sm`}
    >
      {copy.more(hiddenCount)}
    </Link>
  );
}
